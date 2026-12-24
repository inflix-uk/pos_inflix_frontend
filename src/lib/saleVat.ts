/**
 * VAT on normal sales. The backend's src/utils/saleVat.js is the authority and refuses a sale
 * whose total differs, so any change here must be made there too.
 */
export type VatScheme = "vat" | "margin" | "exempt";

export interface VatTreatment {
  scheme: VatScheme;
  /** Percent; always 0 for margin and exempt. */
  rate: number;
}

/** Stored on a sale that had VAT worked out; absent on every other sale. */
export interface SaleVatSnapshot {
  applied: boolean;
  /** True when item prices include VAT; false when VAT was added on top. */
  pricesInclude: boolean;
}

export interface VatPricedItem {
  price: number;
  quantity: number;
  vatScheme?: VatScheme;
  vatRate?: number;
}

export interface SaleVatLine extends VatTreatment {
  netBeforeDiscount: number;
  grossBeforeDiscount: number;
  net: number;
  vat: number;
  gross: number;
}

export interface SaleVatGroup extends VatTreatment {
  net: number;
  vat: number;
  gross: number;
}

export interface SaleVatResult {
  subtotal: number;
  /** Before discount and including VAT, like every sale total in the app. */
  total: number;
  /** VAT contained in what the customer pays after the discount. */
  tax: number;
  lines: SaleVatLine[];
  summary: SaleVatGroup[];
}

const UK_VAT_RATES = [0, 5, 20];
export const DEFAULT_VAT_TREATMENT: VatTreatment = { scheme: "vat", rate: 20 };

/** Choices offered on a cart line. */
export const VAT_TREATMENT_OPTIONS: VatTreatment[] = [
  { scheme: "vat", rate: 20 },
  { scheme: "vat", rate: 5 },
  { scheme: "vat", rate: 0 },
  { scheme: "exempt", rate: 0 },
  { scheme: "margin", rate: 0 },
];

export function vatTreatmentLabel(t: VatTreatment): string {
  if (t.scheme === "margin") return "Margin";
  if (t.scheme === "exempt") return "Exempt";
  return `${t.rate}%`;
}

const toPence = (n: unknown) => Math.round((Number(n) || 0) * 100);
const toPounds = (p: number) => Math.round(p) / 100;

/** Treatment for the tax option picked on the purchase, or null when it says nothing usable. */
export function treatmentFromTax(
  tax: { name?: string; rate?: number; type?: string } | null | undefined
): VatTreatment | null {
  if (!tax || !tax.name) return null;
  if (/margin/i.test(tax.name)) return { scheme: "margin", rate: 0 };
  if (/exempt/i.test(tax.name)) return { scheme: "exempt", rate: 0 };
  if (tax.type && tax.type !== "percentage") return null;
  const rate = Number(tax.rate) || 0;
  // "Normal VAT" saved with no rate must not turn into a 0% sale.
  if (rate === 0) return /zero|\b0\s*%/i.test(tax.name) ? { scheme: "vat", rate: 0 } : null;
  return UK_VAT_RATES.includes(rate) ? { scheme: "vat", rate } : null;
}

export function normalizeTreatment(scheme?: string, rate?: number): VatTreatment | null {
  if (scheme === "margin" || scheme === "exempt") return { scheme, rate: 0 };
  if (scheme !== "vat") return null;
  const r = Number(rate);
  return UK_VAT_RATES.includes(r) ? { scheme, rate: r } : null;
}

/** Staff choice wins, except that goods bought with VAT are not eligible for the margin scheme. */
export function resolveTreatment(chosen: VatTreatment | null, label: VatTreatment | null): VatTreatment {
  if (chosen?.scheme === "margin" && label && label.scheme !== "margin") return label;
  return chosen ?? label ?? DEFAULT_VAT_TREATMENT;
}

export function computeSaleVat(
  items: VatPricedItem[],
  { pricesInclude, discount = 0 }: { pricesInclude: boolean; discount?: number }
): SaleVatResult {
  const base = items.map((item) => {
    const { scheme, rate } = normalizeTreatment(item.vatScheme, item.vatRate) ?? DEFAULT_VAT_TREATMENT;
    const amount = toPence(item.price) * (Number(item.quantity) || 0);
    const taxed = scheme === "vat" && rate > 0;
    const vat = !taxed ? 0 : Math.round(pricesInclude ? (amount * rate) / (100 + rate) : (amount * rate) / 100);
    return { scheme, rate, taxed, amount, vat, gross: pricesInclude ? amount : amount + vat };
  });
  const total = base.reduce((s, l) => s + l.gross, 0);
  const off = Math.min(Math.max(0, toPence(discount)), total);

  let running = 0;
  let shared = 0;
  const groups = new Map<string, SaleVatGroup>();
  const lines = base.map((l): SaleVatLine => {
    running += l.gross;
    const upTo = total > 0 ? Math.round((off * running) / total) : 0;
    const gross = l.gross - (upTo - shared);
    shared = upTo;
    const vat = off === 0 ? l.vat : l.taxed ? Math.round((gross * l.rate) / (100 + l.rate)) : 0;
    const key = `${l.scheme}|${l.rate}`;
    const g = groups.get(key) ?? { scheme: l.scheme, rate: l.rate, net: 0, vat: 0, gross: 0 };
    g.net += gross - vat;
    g.vat += vat;
    g.gross += gross;
    groups.set(key, g);
    return {
      scheme: l.scheme,
      rate: l.rate,
      netBeforeDiscount: toPounds(l.gross - l.vat),
      grossBeforeDiscount: toPounds(l.gross),
      net: toPounds(gross - vat),
      vat: toPounds(vat),
      gross: toPounds(gross),
    };
  });
  const penceGroups = [...groups.values()];
  return {
    subtotal: toPounds(base.reduce((s, l) => s + l.amount, 0)),
    total: toPounds(total),
    tax: toPounds(penceGroups.reduce((s, g) => s + g.vat, 0)),
    lines,
    summary: penceGroups.map((g) => ({ ...g, net: toPounds(g.net), vat: toPounds(g.vat), gross: toPounds(g.gross) })),
  };
}

/** Serial lines whose units have different treatments become one line per treatment. */
export function splitLineByTreatment<
  T extends { quantity: number; serialNumbers?: string[]; vatScheme?: VatScheme; vatRate?: number },
>(item: T, treatmentForSerial: (serial: string | null) => VatTreatment): T[] {
  const serials = (item.serialNumbers ?? []).map((s) => String(s || "").trim()).filter(Boolean);
  const withTreatment = (line: T, t: VatTreatment): T => ({ ...line, vatScheme: t.scheme, vatRate: t.rate });
  if (serials.length === 0) return [withTreatment(item, treatmentForSerial(null))];

  const groups = new Map<string, { t: VatTreatment; serials: string[] }>();
  for (const s of serials) {
    const t = treatmentForSerial(s);
    const key = `${t.scheme}|${t.rate}`;
    const g = groups.get(key);
    if (g) g.serials.push(s);
    else groups.set(key, { t, serials: [s] });
  }
  const parts = [...groups.values()];
  if (parts.length === 1) return [withTreatment(item, parts[0].t)];
  if (item.quantity !== serials.length) {
    // Units can't be told apart, so tax the whole line rather than under-declare.
    return [withTreatment(item, (parts.find((p) => p.t.scheme === "vat" && p.t.rate > 0) ?? parts[0]).t)];
  }
  return parts.map((p) => withTreatment({ ...item, serialNumbers: p.serials, quantity: p.serials.length }, p.t));
}

/** VAT figures for a saved or just-completed sale; null when the sale was made without VAT. */
export function saleVatFigures(sale: {
  vat?: SaleVatSnapshot | null;
  items?: VatPricedItem[];
  discount?: number;
}): SaleVatResult | null {
  if (!sale.vat?.applied) return null;
  return computeSaleVat(sale.items ?? [], { pricesInclude: sale.vat.pricesInclude, discount: sale.discount });
}
