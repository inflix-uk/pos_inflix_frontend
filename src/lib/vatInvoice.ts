/**
 * What a VAT sale has to show on invoices and receipts, shared by every print layout.
 * Rules: gov.uk VATREC5010 (VAT invoice), VATREC16042 (simplified invoice) and the VAT margin
 * scheme record rules (no VAT shown, "margin scheme - second hand goods").
 */
import { saleVatFigures, vatTreatmentLabel, type SaleVatSnapshot, type VatPricedItem } from "./saleVat";

export const MARGIN_SCHEME_WORDING = "Margin scheme - second hand goods";

interface VatSale {
  vat?: SaleVatSnapshot | null;
  items: VatPricedItem[];
  discount: number;
  discountType?: "flat" | "percent";
  discountValue?: number;
}

export interface VatInvoiceView {
  /** "VAT Invoice", or "Invoice" when nothing on the sale is a VAT supply (e.g. all margin scheme). */
  title: string;
  isVatInvoice: boolean;
  vatNumber: string;
  /** Per item: price before VAT (margin scheme items: the full price), line amount, VAT rate. */
  lines: Array<{ unit: number; amount: number; rate: string }>;
  subtotalLabel: string;
  subtotal: number;
  /** Discount and VAT rows printed between the subtotal and the total. */
  rows: Array<{ label: string; value: number }>;
  totalLabel: string;
  total: number;
  notes: string[];
}

function discountSuffix(sale: VatSale): string {
  return sale.discountType === "percent" && sale.discountValue
    ? ` (${Math.min(100, Number(sale.discountValue))}%)`
    : "";
}

const money = (n: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n);
const round2 = (n: number) => Math.round(n * 100) / 100;

/** An empty VAT number on the branch falls back to Settings → About. */
export function resolveVatNumber(
  location: { vatNumber?: string } | null | undefined,
  about: { vatNumber?: string }
): string {
  return (location?.vatNumber || "").trim() || (about.vatNumber || "").trim();
}

/** null for sales made without VAT: layouts then print exactly as before. */
export function vatInvoiceView(sale: VatSale, vatNumber: string): VatInvoiceView | null {
  const figures = saleVatFigures(sale);
  if (!figures) return null;
  const hasVatSupply = figures.summary.some((g) => g.scheme === "vat");
  const hasMargin = figures.summary.some((g) => g.scheme === "margin");
  const subtotal = round2(figures.lines.reduce((s, l) => s + l.netBeforeDiscount, 0));
  const net = round2(figures.lines.reduce((s, l) => s + l.net, 0));
  const total = round2(figures.lines.reduce((s, l) => s + l.gross, 0));

  const rows: VatInvoiceView["rows"] = [];
  if (subtotal - net > 0) {
    rows.push({ label: `Discount${discountSuffix(sale)}${hasVatSupply ? " before VAT" : ""}`, value: -round2(subtotal - net) });
    if (hasVatSupply) rows.push({ label: "Net total before VAT", value: net });
  }
  figures.summary
    .filter((g) => g.scheme === "vat")
    .forEach((g) => rows.push({ label: `VAT ${g.rate}% on ${money(g.net)}`, value: g.vat }));

  return {
    title: hasVatSupply ? "VAT Invoice" : "Invoice",
    isVatInvoice: hasVatSupply,
    vatNumber,
    lines: figures.lines.map((l, i) => {
      const qty = Number(sale.items[i].quantity) || 0;
      return {
        unit: qty > 0 ? round2(l.netBeforeDiscount / qty) : 0,
        amount: l.netBeforeDiscount,
        rate: vatTreatmentLabel(l),
      };
    }),
    subtotalLabel: hasVatSupply ? "Subtotal before VAT" : "Subtotal",
    subtotal,
    rows,
    totalLabel: hasVatSupply ? "Total including VAT" : "Invoice total",
    total,
    notes: hasMargin
      ? [`Items marked "Margin": ${MARGIN_SCHEME_WORDING}. No VAT can be reclaimed on them.`]
      : [],
  };
}

export interface VatReceiptView {
  vatNumber: string;
  /** Per item, including VAT: receipts show what the customer pays. */
  lines: Array<{ unit: number; amount: number }>;
  subtotal: number;
  rows: Array<{ label: string; value: string }>;
  notes: string[];
}

export function vatReceiptView(sale: VatSale, vatNumber: string): VatReceiptView | null {
  const figures = saleVatFigures(sale);
  if (!figures) return null;
  return {
    vatNumber,
    lines: figures.lines.map((l, i) => {
      const qty = Number(sale.items[i].quantity) || 0;
      return { unit: qty > 0 ? round2(l.grossBeforeDiscount / qty) : 0, amount: l.grossBeforeDiscount };
    }),
    subtotal: figures.total,
    rows: figures.summary.map((g) =>
      g.scheme === "vat"
        ? { label: `VAT ${g.rate}% in ${money(g.gross)}:`, value: money(g.vat) }
        : { label: g.scheme === "margin" ? "Margin scheme items:" : "VAT exempt items:", value: money(g.gross) }
    ),
    notes: figures.summary.some((g) => g.scheme === "margin") ? [MARGIN_SCHEME_WORDING] : [],
  };
}
