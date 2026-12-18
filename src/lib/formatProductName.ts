/** Live input: uppercase, no leading spaces, collapse duplicate spaces (keeps trailing space while typing). */
export function formatProductNameInput(value: string | null | undefined): string {
  if (value == null) return "";
  return String(value)
    .toUpperCase()
    .replace(/^\s+/, "")
    .replace(/\s{2,}/g, " ");
}

/** Final value for save/display: trim, uppercase, single spaces between words. */
export function formatProductName(value: string | null | undefined): string {
  if (value == null || String(value).trim() === "") return "";
  return String(value).trim().replace(/\s+/g, " ").toUpperCase();
}

/**
 * Barcodes (EAN-8, UPC-A, EAN-13, GTIN-14) are sometimes scanned into the product
 * Name field on a purchase, e.g. "6438409110596 NOKIA 105 UK MODEL 1GB NEW ACT".
 * They are for scanning only, so split them out of the name for display.
 * Returns the cleaned name and the first barcode found (if any).
 * If the name is nothing but a barcode, the name is left as it is.
 */
const BARCODE_TOKEN = /(^|\s)\d{8,14}(?=\s|$)/g;

export function splitBarcodeFromName(value: string | null | undefined): { name: string; barcode?: string } {
  const raw = value == null ? "" : String(value);
  const matches = raw.match(BARCODE_TOKEN);
  if (!matches) return { name: raw };
  const cleaned = raw.replace(BARCODE_TOKEN, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return { name: raw };
  return { name: cleaned, barcode: matches[0].trim() };
}
