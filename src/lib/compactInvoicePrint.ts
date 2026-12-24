/**
 * Compact A4 dispatch / invoice PDF: same content as the original dispatch note
 * (Settings → Notes & Terms → "A4 invoice / dispatch" toggles), laid out to waste less space:
 * one-band header, tight table rows, totals + account summary beside payments,
 * one total block instead of separate "Grand total" and "Invoice Summary" sections.
 * The original layout (buildInvoicePdf) is unchanged.
 */
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { mergeInvoicePdfPrintOptions } from "./invoicePdfPrintOptions";
import { resolveVatNumber, vatInvoiceView } from "./vatInvoice";
import {
  formatDateShort,
  getLocationHeaderLines,
  invoiceItemsSummaryLine,
  invoiceSerialDetailLine,
  shouldShowWholesaleAccountSummary,
  type InvoiceSettings,
  type LocationForHeader,
  type SaleForPrint,
} from "./invoicePrint";

const MONEY_EPS = 0.004;
const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 12;
const BOTTOM = PAGE_H - 14;

const INK: [number, number, number] = [20, 20, 20];
const MUTED: [number, number, number] = [105, 105, 105];
const RULE: [number, number, number] = [215, 215, 215];
const BAND: [number, number, number] = [243, 244, 246];

const formatMoney = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 2 }).format(n);

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function loadImageDimensions(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = src;
  });
}

/** Cut text to fit a width, ending in "…" when shortened. */
function fit(doc: jsPDF, text: string, maxW: number): string {
  const t = String(text ?? "");
  if (doc.getTextWidth(t) <= maxW) return t;
  let lo = 0;
  let hi = t.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (doc.getTextWidth(t.slice(0, mid) + "…") <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return t.slice(0, lo).trimEnd() + "…";
}

function rule(doc: jsPDF, x1: number, x2: number, y: number) {
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.1);
  doc.line(x1, y, x2, y);
}

/** Build the compact A4 invoice PDF. Returns a blob URL for open/print. */
export async function buildCompactInvoicePdf(
  sale: SaleForPrint,
  settings: InvoiceSettings,
  location?: LocationForHeader | null,
  variantAttributeSlugsOrderBySku: Record<string, string[]> = {}
): Promise<string> {
  const vatView = vatInvoiceView(sale, resolveVatNumber(location, settings.about));
  const io = {
    ...mergeInvoicePdfPrintOptions(settings.notesTerms.invoicePdfPrint),
    // A VAT invoice has to show these whatever the layout settings say.
    ...(vatView ? { showBillTo: true, showItemsSummary: true, showInvoiceSummary: true } : {}),
  };
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = MARGIN;
  const right = PAGE_W - MARGIN;
  const width = right - left;
  let y = MARGIN;

  const newPage = () => {
    doc.addPage();
    y = MARGIN;
  };
  /** Start a new page when the next `h` mm would run past the bottom margin. */
  const ensure = (h: number) => {
    if (y + h > BOTTOM) {
      newPage();
      return true;
    }
    return false;
  };

  // ---------- Header band: company (left) | title, ref, date, QR (right) ----------
  const headerName = location?.name ?? settings.about.appName ?? "Company";
  const addressLines = location
    ? getLocationHeaderLines(location)
    : (settings.about.companyAddress || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const showsHeaderName = !(io.showLogo && settings.about.logo) && io.showCompanyName;
  if (vatView && !showsHeaderName) addressLines.unshift(headerName);
  if (vatView?.vatNumber) addressLines.push(`VAT no. ${vatView.vatNumber}`);

  let leftY = MARGIN;
  let logoRendered = false;
  if (io.showLogo && settings.about.logo) {
    try {
      const format = (settings.about.logo as string).startsWith("data:image/jpeg") ? "JPEG" : "PNG";
      const maxW = 32;
      const maxH = 12;
      const { width: natW, height: natH } = await loadImageDimensions(settings.about.logo as string);
      const aspect = natW > 0 && natH > 0 ? natW / natH : maxW / maxH;
      let w = maxW;
      let h = w / aspect;
      if (h > maxH) {
        h = maxH;
        w = h * aspect;
      }
      doc.addImage(settings.about.logo, format, left, MARGIN, w, h);
      leftY = MARGIN + h + 3;
      logoRendered = true;
    } catch {
      /* ignore invalid image */
    }
  }
  if (!logoRendered && io.showCompanyName) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(...INK);
    doc.text(fit(doc, headerName, width * 0.55), left, MARGIN + 5);
    leftY = MARGIN + 9;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  addressLines.forEach((line) => {
    doc.text(fit(doc, line, width * 0.55), left, leftY);
    leftY += 3.6;
  });

  const qrPayload = String(sale.reference || "").trim() || String(sale._id || "");
  const qrMm = Math.min(io.invoiceReferenceQrSizeMm, 17);
  let qrDrawn = false;
  if (io.showInvoiceReferenceQr && qrPayload) {
    try {
      const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 200, margin: 0, errorCorrectionLevel: "M" });
      doc.addImage(qrDataUrl, "PNG", right - qrMm, MARGIN, qrMm, qrMm);
      qrDrawn = true;
    } catch {
      /* ignore QR failure */
    }
  }
  const titleRight = qrDrawn ? right - qrMm - 3 : right;
  const titleText = vatView?.title || settings.about.invoicePdfTitle || "Dispatch Note";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...INK);
  doc.text(titleText, titleRight, MARGIN + 4.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(`Ref: ${sale.reference}`, titleRight, MARGIN + 9.5, { align: "right" });
  doc.text(`${vatView?.isVatInvoice ? "Date / tax point" : "Date"}: ${formatDate(sale.createdAt)}`, titleRight, MARGIN + 13.5, { align: "right" });

  y = Math.max(leftY, MARGIN + (qrDrawn ? qrMm : 14)) + 2;
  rule(doc, left, right, y);
  y += 4.5;

  // ---------- Bill to ----------
  if (io.showBillTo) {
    const retailLike = sale.type === "retail" || sale.type === "repair";
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text("BILL TO", left, y);
    y += 4;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text(fit(doc, sale.customerName || (retailLike ? "Walk-in Customer" : "—"), width), left, y);
    doc.setFont("helvetica", "normal");
    y += 4;
    const addr = (sale.customerAddress || "").trim();
    if (addr) {
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      // Address on one line when it fits, separated by commas.
      const parts = addr.split("\n").map((l) => l.trim()).filter(Boolean);
      const lines = doc.splitTextToSize(parts.join(", "), width) as string[];
      lines.slice(0, 3).forEach((line) => {
        doc.text(line, left, y);
        y += 3.6;
      });
    }
    y += 2;
  }

  // ---------- Items table ----------
  const colNum = left + 1.5;
  const colItem = left + 8;
  const colAmount = right - 1.5;
  const colVat = right - 24;
  const colUnit = right - (vatView ? 38 : 26);
  const colQty = right - (vatView ? 58 : 46);
  const itemTextW = colQty - colItem - 6;
  const rowH = 4.8;

  const itemsHeader = () => {
    doc.setFillColor(...BAND);
    doc.rect(left, y - 3.6, width, 5.4, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("#", colNum, y);
    doc.text("Item", colItem, y);
    doc.text("Qty", colQty, y, { align: "right" });
    doc.text("Unit price", colUnit, y, { align: "right" });
    if (vatView) doc.text("VAT", colVat, y, { align: "right" });
    doc.text("Amount", colAmount, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...INK);
    y += 5;
  };

  const totalQty = sale.items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  if (io.showItemsSummary) {
    ensure(20);
    itemsHeader();
    doc.setFontSize(9);
    sale.items.forEach((item, idx) => {
      if (ensure(rowH)) {
        itemsHeader();
        doc.setFontSize(9);
      }
      const slugOrder = item.sku ? variantAttributeSlugsOrderBySku[item.sku] : undefined;
      doc.text(String(idx + 1), colNum, y);
      doc.text(fit(doc, invoiceItemsSummaryLine(item, slugOrder), itemTextW), colItem, y);
      doc.text(String(item.quantity), colQty, y, { align: "right" });
      const vatLine = vatView?.lines[idx];
      doc.text(formatMoney(vatLine ? vatLine.unit : item.price), colUnit, y, { align: "right" });
      if (vatLine) doc.text(vatLine.rate, colVat, y, { align: "right" });
      doc.text(formatMoney(vatLine ? vatLine.amount : item.price * item.quantity), colAmount, y, { align: "right" });
      y += rowH;
    });
    y -= 1.6;
    rule(doc, left, right, y);
    y += 4.4;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text(vatView ? vatView.subtotalLabel : "Total", colItem, y);
    doc.text(String(totalQty), colQty, y, { align: "right" });
    doc.text(formatMoney(vatView ? vatView.subtotal : sale.subtotal), colAmount, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    y += 6;
  }

  // ---------- Payments (left) | Totals + account summary (right) ----------
  const payments = sale.payments || {};
  const paymentLines: string[] = [];
  const hasPayments = payments.cash || payments.card || payments.bank || payments.credit;
  if (io.showPayments && hasPayments) {
    const dateStr = formatDateShort(sale.createdAt);
    if (payments.cash) paymentLines.push(`${dateStr} — Cash — ${formatMoney(payments.cash)}`);
    if (payments.card) paymentLines.push(`${dateStr} — Card — ${formatMoney(payments.card)}`);
    if (payments.bank) paymentLines.push(`${dateStr} — Bank — ${formatMoney(payments.bank)}`);
    if (payments.credit) paymentLines.push(`${dateStr} — Balance to pay — ${formatMoney(payments.credit)}`);
  }

  type SummaryRow = { label: string; value: string; strong?: boolean; ruleAbove?: boolean };
  const summary: SummaryRow[] = [];
  const discountAmt = Number(sale.discount) || 0;
  const invoiceTotal = (Number(sale.total) || 0) - discountAmt;
  if (vatView) {
    summary.push({ label: vatView.subtotalLabel, value: formatMoney(vatView.subtotal) });
    vatView.rows.forEach(({ label, value }) => summary.push({ label, value: formatMoney(value) }));
    summary.push({ label: vatView.totalLabel, value: formatMoney(vatView.total), strong: true, ruleAbove: true });
  } else if (io.showInvoiceSummary) {
    if (discountAmt > 0) {
      summary.push({ label: "Subtotal", value: formatMoney(sale.subtotal) });
      const discLabel =
        sale.discountType === "percent" && sale.discountValue
          ? `Discount (${Math.min(100, Number(sale.discountValue))}%)`
          : "Discount";
      summary.push({ label: discLabel, value: `-${formatMoney(discountAmt)}` });
    }
    summary.push({ label: "Invoice Total", value: formatMoney(invoiceTotal), strong: true });
  }
  if (io.showAccountSummary && sale.type === "wholesale" && shouldShowWholesaleAccountSummary(sale)) {
    const prevBal = Number(sale.previousBalance) || 0;
    const hasCredit = prevBal < -MONEY_EPS;
    const dueBefore = prevBal + invoiceTotal;
    const received = (Number(payments.cash) || 0) + (Number(payments.card) || 0) + (Number(payments.bank) || 0);
    const balanceDue = dueBefore - received;
    summary.push({
      label: hasCredit ? "Previous Balance (Credit)" : "Previous Balance",
      value: hasCredit ? "-" + formatMoney(-prevBal) : formatMoney(prevBal),
      ruleAbove: summary.length > 0,
    });
    summary.push({
      label: hasCredit ? "Invoice Total after Credit" : "Invoice Total + Previous Balance",
      value: formatMoney(dueBefore),
    });
    if (received > 0) summary.push({ label: "Payments Received", value: "-" + formatMoney(received) });
    if (balanceDue < -MONEY_EPS) summary.push({ label: "Credit Remaining on Account", value: formatMoney(-balanceDue) });
    summary.push({ label: "Balance Due", value: formatMoney(Math.max(0, balanceDue)), strong: true, ruleAbove: true });
  }

  if (paymentLines.length > 0 || summary.length > 0) {
    const lineH = 4.6;
    const blockH =
      Math.max(paymentLines.length * 4 + 5, summary.reduce((h, r) => h + lineH + (r.ruleAbove ? 1.5 : 0), 0)) + 3;
    ensure(blockH);
    const top = y;
    const boxLeft = left + width * 0.5;

    if (paymentLines.length > 0) {
      let py = top;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text("Payments", left, py);
      py += 4.2;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      paymentLines.forEach((line) => {
        doc.text(fit(doc, line, boxLeft - left - 4), left, py);
        py += 4;
      });
      doc.setTextColor(...INK);
    }

    let sy = top;
    summary.forEach((row) => {
      if (row.ruleAbove) {
        rule(doc, boxLeft, right, sy - 3.2);
        sy += 1.5;
      }
      doc.setFont("helvetica", row.strong ? "bold" : "normal");
      doc.setFontSize(row.strong ? 10.5 : 8.5);
      doc.setTextColor(...(row.strong ? INK : MUTED));
      doc.text(row.label, boxLeft, sy);
      doc.setTextColor(...INK);
      doc.text(row.value, right, sy, { align: "right" });
      sy += lineH;
    });
    doc.setFont("helvetica", "normal");
    y = Math.max(top + paymentLines.length * 4 + 4.2, sy) + 2;
  }

  vatView?.notes.forEach((note) => {
    ensure(5);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(fit(doc, note, width), left, y);
    doc.setTextColor(...INK);
    y += 6;
  });

  // ---------- Serial details ----------
  const hasSerials = sale.items.some((i) => i.serialNumbers && i.serialNumbers.length > 0);
  if (io.showSerialDetails && hasSerials) {
    const colSerial = left + 8;
    const colSerialItem = left + 43;
    const serialRowH = 4.3;
    const serialHeader = () => {
      doc.setFillColor(...BAND);
      doc.rect(left, y - 3.6, width, 5.4, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text("#", colNum, y);
      doc.text("Serial / IMEI", colSerial, y);
      doc.text("Item", colSerialItem, y);
      doc.text("Unit price", colAmount, y, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...INK);
      y += 4.8;
    };
    ensure(16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text("Serial Items Details", left, y);
    y += 4.6;
    serialHeader();
    doc.setFontSize(8.5);
    let rowNum = 0;
    sale.items.forEach((item, itemIdx) => {
      if (!item.serialNumbers || item.serialNumbers.length === 0) return;
      const slugOrder = item.sku ? variantAttributeSlugsOrderBySku[item.sku] : undefined;
      item.serialNumbers.forEach((serial) => {
        if (ensure(serialRowH)) {
          serialHeader();
          doc.setFontSize(8.5);
        }
        rowNum += 1;
        doc.text(String(rowNum), colNum, y);
        doc.text(fit(doc, String(serial), colSerialItem - colSerial - 2), colSerial, y);
        doc.text(fit(doc, invoiceSerialDetailLine(item, serial, slugOrder), colAmount - colSerialItem - 22), colSerialItem, y);
        doc.text(formatMoney(vatView ? vatView.lines[itemIdx].unit : item.price), colAmount, y, { align: "right" });
        y += serialRowH;
      });
    });
    y += 2;
  }

  // ---------- Terms, payment note, bank details ----------
  const footerBlocks: { lines: string[]; bold?: boolean }[] = [];
  doc.setFontSize(7.5);
  if (io.showPdfSalesTerms && settings.notesTerms.pdfSalesTerms) {
    footerBlocks.push({ lines: doc.splitTextToSize(settings.notesTerms.pdfSalesTerms, width) as string[] });
  }
  if (io.showPaymentNote && settings.notesTerms.paymentNote) {
    footerBlocks.push({ lines: doc.splitTextToSize(settings.notesTerms.paymentNote, width) as string[] });
  }
  const bank = settings.bankAccounts.find((b) => b.isDefault) || settings.bankAccounts[0];
  if (io.showBankDetails && bank) {
    const parts = [
      `Bank: ${bank.bankName} | ${bank.accountName}`,
      `Sort code: ${bank.sortCode}`,
      `Account: ${bank.accountNumber}`,
    ];
    if (bank.iban) parts.push(`IBAN: ${bank.iban}`);
    footerBlocks.push({ lines: doc.splitTextToSize(parts.join("   "), width) as string[], bold: true });
  }
  if (footerBlocks.length > 0) {
    ensure(8);
    rule(doc, left, right, y);
    y += 3.8;
    footerBlocks.forEach((block) => {
      doc.setFont("helvetica", block.bold ? "bold" : "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...(block.bold ? INK : MUTED));
      block.lines.forEach((line) => {
        ensure(3.4);
        doc.text(line, left, y);
        y += 3.4;
      });
      y += 1;
    });
  }

  // ---------- Page numbers (only when more than one page) ----------
  const pages = doc.getNumberOfPages();
  if (pages > 1) {
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(`${sale.reference} · Page ${p} of ${pages}`, right, PAGE_H - 7, { align: "right" });
    }
  }
  doc.setTextColor(0, 0, 0);

  return URL.createObjectURL(doc.output("blob"));
}
