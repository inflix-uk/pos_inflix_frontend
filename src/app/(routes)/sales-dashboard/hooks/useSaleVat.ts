"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { salesApi, type SaleItemPayload } from "../service/salesApi";
import {
  computeSaleVat,
  normalizeTreatment,
  resolveTreatment,
  splitLineByTreatment,
  treatmentFromTax,
  type VatScheme,
  type VatTreatment,
} from "@/lib/saleVat";

/** The parts of a cart or sale line that decide its VAT. */
export interface VatSourceLine {
  sku: string;
  serialNumbers?: string[];
  purchaseId?: string;
  purchaseItemId?: string;
  vatScheme?: VatScheme;
  vatRate?: number;
}

const NO_IMEI_SKU = /^([a-f0-9]{24})-([a-f0-9]{24})-no-imei$/i;

const cleanSerials = (line: VatSourceLine) =>
  (line.serialNumbers ?? []).map((s) => String(s || "").trim()).filter(Boolean);

/** Same rule as the backend: a non-serial line is tied to its purchase by SKU, else by its ids. */
function purchaseLineOf(line: VatSourceLine): { purchaseId: string; purchaseItemId: string } | null {
  const m = NO_IMEI_SKU.exec(line.sku.trim());
  if (m) return { purchaseId: m[1], purchaseItemId: m[2] };
  if (line.purchaseId && line.purchaseItemId) {
    return { purchaseId: line.purchaseId, purchaseItemId: line.purchaseItemId };
  }
  return null;
}

type Labels = Record<string, VatTreatment | null>;

/**
 * Works out VAT for the lines being sold. A line uses the treatment staff picked, else the tax
 * option on its purchase, else 20%. The backend repeats this and refuses a different total.
 */
export function useSaleVat(
  items: SaleItemPayload[],
  opts: {
    enabled: boolean;
    pricesInclude: boolean;
    /** Lines of the sale being edited: units already sold on the margin scheme stay on it. */
    soldItems?: VatSourceLine[];
  }
) {
  const { enabled, pricesInclude, soldItems } = opts;
  const [labels, setLabels] = useState<Labels>({});
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const requestKey = useMemo(() => {
    if (!enabled) return "";
    const serials = new Set<string>();
    const lines = new Map<string, { purchaseId: string; purchaseItemId: string }>();
    for (const item of items) {
      const own = cleanSerials(item);
      own.filter((s) => !(`s:${s}` in labels)).forEach((s) => serials.add(s));
      const ref = own.length === 0 ? purchaseLineOf(item) : null;
      if (ref && !(`i:${ref.purchaseItemId}` in labels)) lines.set(ref.purchaseItemId, ref);
    }
    return serials.size + lines.size > 0 ? JSON.stringify([[...serials], [...lines.values()]]) : "";
  }, [enabled, items, labels]);

  useEffect(() => {
    if (!requestKey) return;
    const [serials, lines] = JSON.parse(requestKey) as [string[], { purchaseId: string; purchaseItemId: string }[]];
    let cancelled = false;
    salesApi
      .getItemTaxes({ serials, items: lines })
      .then(({ data }) => {
        if (cancelled) return;
        const next: Labels = {};
        serials.forEach((s) => { next[`s:${s}`] = treatmentFromTax(data?.serials?.[s]); });
        lines.forEach((l) => { next[`i:${l.purchaseItemId}`] = treatmentFromTax(data?.items?.[l.purchaseItemId]); });
        setLabels((prev) => ({ ...prev, ...next }));
      })
      .catch(() => {
        if (!cancelled) setFailedKey(requestKey);
      });
    return () => { cancelled = true; };
  }, [requestKey]);

  const soldOnMargin = useMemo(
    () =>
      new Set(
        (soldItems ?? [])
          .filter((i) => i.vatScheme === "margin")
          .flatMap((i) => {
            const own = cleanSerials(i);
            return own.length > 0 ? own : [i.sku];
          })
      ),
    [soldItems]
  );

  const labelOf = useCallback(
    (line: VatSourceLine, serial: string | null): VatTreatment | null => {
      if (soldOnMargin.has(serial ?? line.sku)) return { scheme: "margin", rate: 0 };
      if (serial != null) return labels[`s:${serial}`] ?? null;
      const ref = purchaseLineOf(line);
      return ref ? labels[`i:${ref.purchaseItemId}`] ?? null : null;
    },
    [labels, soldOnMargin]
  );

  const unitsOf = (line: VatSourceLine): (string | null)[] => {
    const own = cleanSerials(line);
    return own.length > 0 ? own : [null];
  };

  /** One entry unless the line mixes units with different treatments. */
  const treatmentsFor = useCallback(
    (line: VatSourceLine): VatTreatment[] => {
      const chosen = normalizeTreatment(line.vatScheme, line.vatRate);
      const seen = new Map<string, VatTreatment>();
      for (const unit of unitsOf(line)) {
        const t = resolveTreatment(chosen, labelOf(line, unit));
        seen.set(`${t.scheme}|${t.rate}`, t);
      }
      return [...seen.values()];
    },
    [labelOf]
  );

  /** False when any unit was bought with VAT. */
  const marginAllowedFor = useCallback(
    (line: VatSourceLine): boolean =>
      unitsOf(line).every((unit) => {
        const label = labelOf(line, unit);
        return !label || label.scheme === "margin";
      }),
    [labelOf]
  );

  const saleItems = useMemo(
    () =>
      enabled
        ? items.flatMap((item) => {
            const chosen = normalizeTreatment(item.vatScheme, item.vatRate);
            return splitLineByTreatment(item, (serial) => resolveTreatment(chosen, labelOf(item, serial)));
          })
        : items,
    [enabled, items, labelOf]
  );
  const result = useMemo(
    () => (enabled ? computeSaleVat(saleItems, { pricesInclude }) : null),
    [enabled, saleItems, pricesInclude]
  );

  return {
    /** Before any discount (the backend applies it to the VAT); null when the shop doesn't charge VAT. */
    result,
    /** Lines to save: every line has its treatment, and mixed lines are split. */
    saleItems,
    treatmentsFor,
    marginAllowedFor,
    /** True until the purchases' tax options are known; a failed lookup stops blocking. */
    loading: Boolean(requestKey) && failedKey !== requestKey,
  };
}
