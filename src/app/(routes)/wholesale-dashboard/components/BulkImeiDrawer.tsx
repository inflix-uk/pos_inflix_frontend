"use client";

import React, { useState, useMemo } from "react";
import { X, Loader2, FileUp, AlertCircle } from "lucide-react";
import { salesApi, primeSerialCache, type BatchSerialResult } from "../../sales-dashboard/service/salesApi";
import type { POSProduct } from "../../sales-dashboard/types";

// Picked up when copying from WhatsApp or Excel. The backend strips them too (serialUtil.js),
// so they must go here as well or its answers can't be matched to what was pasted.
const INVISIBLE_CHARS = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;

function parseSerials(text: string): { serials: string[]; repeated: number } {
 const raw = text.replace(INVISIBLE_CHARS, "").split(/[\n,\s]+/).filter(Boolean);
 const serials = [...new Set(raw)];
 return { serials, repeated: raw.length - serials.length };
}

type SkipReason = "already_in_cart" | "already_sold" | "returned_to_supplier" | "not_found" | "not_checked";

const REASON_LABELS: Record<SkipReason, string> = {
 already_in_cart: "Already in cart",
 already_sold: "Already sold",
 returned_to_supplier: "Returned to supplier",
 not_found: "Not in stock / unknown",
 not_checked: "Not checked",
};

interface SkippedSerial {
 serial: string;
 reason: SkipReason;
 detail?: string;
}

interface BulkImeiDrawerProps {
 isOpen: boolean;
 onClose: () => void;
 addBulkSerialsToCart: (products: POSProduct[]) => void;
 showMessage: (type: "success" | "error", text: string) => void;
 cartSerials?: Set<string>;
 /** Selected customer's price group, so bulk units get the same price as scanned ones. */
 pricingGroupId?: string;
 disabled?: boolean;
}

export function BulkImeiDrawer({
 isOpen,
 onClose,
 addBulkSerialsToCart,
 showMessage,
 cartSerials = new Set(),
 pricingGroupId,
 disabled = false,
}: BulkImeiDrawerProps) {
 const [imeisList, setImeisList] = useState("");
 const [adding, setAdding] = useState(false);
 const [lastResult, setLastResult] = useState<{ added: number; skipped: SkippedSerial[] } | null>(null);

 const { serials, repeated } = useMemo(() => parseSerials(imeisList), [imeisList]);

 const handleAddItems = async () => {
 if (serials.length === 0) {
 showMessage("error", "Enter at least one serial / IMEI.");
 return;
 }
 if (disabled) {
 showMessage("error", "Select customer first to add items.");
 return;
 }
 setAdding(true);
 setLastResult(null);
 const toAdd: POSProduct[] = [];
 const outcome = new Map<string, SkippedSerial | "added">();
 const skip = (serial: string, reason: SkipReason, detail?: string) => outcome.set(serial, { serial, reason, detail });

 for (const serial of serials) {
 if (cartSerials.has(serial)) skip(serial, "already_in_cart");
 }
 const serialsToLookup = serials.filter((s) => !cartSerials.has(s));

 if (serialsToLookup.length > 0) {
 let results: BatchSerialResult[];
 try {
 const res = await salesApi.getFindInStockSerialsBatch(serialsToLookup, pricingGroupId);
 results = res.data.results;
 } catch {
 setAdding(false);
 showMessage("error", "Couldn't check the IMEIs, so none were added. Try again.");
 return;
 }
 primeSerialCache(results);
 for (const r of results) {
  if (r.status === "in_stock" && r.product) {
  const d = r.product;
  toAdd.push({
  sku: d.sku,
  name: d.name,
  category: d.category ?? "",
  brand: d.brand ?? "",
  price: `£${Number(d.price).toFixed(2)}`,
  unit: "piece",
  qty: 1,
  iconColor: "text-orange-600",
  serialNumber: d.serial,
  grade: d.grade,
  colour: d.colour,
  brandModel: d.brandModel,
  capacity: d.capacity,
  inventoryDate: d.purchaseDate ?? undefined,
  unitCost: d.unitCost != null ? Number(d.unitCost) : undefined,
  purchaseId: d.purchaseId ?? undefined,
  purchaseItemId: d.purchaseItemId ?? undefined,
  });
  outcome.set(r.serial, "added");
  } else if (r.status === "already_sold") {
  skip(r.serial, "already_sold", [r.soldInfo?.reference, r.soldInfo?.customerName].filter(Boolean).join(", "));
  } else if (r.status === "returned_to_supplier") {
  skip(r.serial, "returned_to_supplier");
  } else {
  skip(r.serial, "not_found");
  }
 }
 }

 // Go by what was pasted, not by what came back: anything without an answer is reported too.
 const skipped = serials.flatMap((serial): SkippedSerial[] => {
 const o = outcome.get(serial);
 if (o === "added") return [];
 return [o ?? { serial, reason: "not_checked" }];
 });

 if (toAdd.length > 0) addBulkSerialsToCart(toAdd);
 setAdding(false);

 if (skipped.length === 0) {
 showMessage("success", `Added ${toAdd.length} item${toAdd.length === 1 ? "" : "s"} to cart.`);
 setImeisList("");
 onClose();
 return;
 }

 // Stay open with only the IMEIs that still need attention.
 setImeisList(skipped.map((s) => s.serial).join("\n"));
 setLastResult({ added: toAdd.length, skipped });
 showMessage("error", `Added ${toAdd.length} of ${serials.length}. ${skipped.length} not added: check the list.`);
 };

 const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
 const file = e.target.files?.[0];
 if (!file) return;
 const reader = new FileReader();
 reader.onload = () => {
 const text = String(reader.result ?? "");
 setImeisList((prev) => (prev ? `${prev}\n${text}` : text));
 };
 reader.readAsText(file);
 e.target.value = "";
 };

 const handleClose = () => {
 if (!adding) {
 setImeisList("");
 setLastResult(null);
 onClose();
 }
 };

 if (!isOpen) return null;

 return (
 <div className="fixed inset-0 z-50 flex justify-end">
 <div className="absolute inset-0 bg-black/40" onClick={handleClose} aria-hidden />
 <div
 className="relative w-full max-w-xl bg-white shadow-2xl flex flex-col max-h-full overflow-hidden"
 role="dialog"
 aria-labelledby="bulk-imeis-drawer-title"
 aria-modal="true"
 >
 <div className="flex items-center justify-between shrink-0 px-6 py-4 border-b border-gray-200">
  <h2 id="bulk-imeis-drawer-title" className="text-lg font-semibold text-gray-900">
  Bulk IMEIs
  </h2>
  <button
  type="button"
  onClick={handleClose}
  disabled={adding}
  className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
  aria-label="Close"
  >
  <X className="h-5 w-5" />
  </button>
 </div>

 <div className="flex-1 overflow-y-auto p-6 space-y-4">
  <p className="text-sm text-gray-600">
  Paste IMEIs/serials (one per line or comma-separated), or upload a CSV/text file. We’ll validate and add only in-stock items.
  </p>
  <div>
  <label htmlFor="bulk-imeis-paste" className="block text-sm font-medium text-gray-700 mb-1">
  IMEIs / serials
  </label>
  <textarea
  id="bulk-imeis-paste"
  value={imeisList}
  onChange={(e) => setImeisList(e.target.value)}
  placeholder="Paste or type one per line (or comma-separated). Repeats are added once."
  rows={12}
  className="w-full rounded-xl border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-y min-h-[240px] font-mono text-sm"
  disabled={adding || disabled}
  aria-describedby="bulk-imeis-count"
  />
  <p id="bulk-imeis-count" className="mt-1 text-sm text-gray-500">
  {serials.length} unique serial(s)
  {repeated > 0 && (
  <span className="text-neutral-600 ml-1">· {repeated} repeated, counted once</span>
  )}
  </p>
  </div>
  <div>
  <label className="block text-sm font-medium text-gray-700 mb-1">Or upload file</label>
  <label className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer">
  <FileUp className="h-4 w-4" />
  Choose CSV / text
  <input type="file" accept=".csv,.txt,text/plain" onChange={handleFileUpload} className="sr-only" />
  </label>
  </div>

  {lastResult && (
  <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-3">
  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-red-800">
  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
  {lastResult.skipped.length} not added to the cart
  </h3>
  <p className="text-sm text-gray-700">
  {lastResult.added > 0 ? `${lastResult.added} added. ` : ""}The ones below are not on this order. They are still in the box above so you can fix them and try again.
  </p>
  <ul className="max-h-60 overflow-y-auto divide-y divide-red-100 rounded-lg border border-red-200 bg-white text-sm">
  {lastResult.skipped.map(({ serial, reason, detail }) => (
   <li key={serial} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
   <span className="font-mono text-gray-900 break-all">{serial}</span>
   <span className="text-right text-gray-600">
   {REASON_LABELS[reason]}
   {detail ? ` (${detail})` : ""}
   </span>
   </li>
  ))}
  </ul>
  </div>
  )}
 </div>

 <div className="shrink-0 flex justify-end gap-2 px-6 py-4 border-t border-gray-200 bg-gray-50">
  <button
  type="button"
  onClick={handleClose}
  disabled={adding}
  className="px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 disabled:opacity-50"
  >
  Close
  </button>
  <button
  type="button"
  onClick={handleAddItems}
  disabled={adding || serials.length === 0 || disabled}
  className="px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
  aria-label="Add valid IMEIs to cart"
  >
  {adding ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
  Add valid IMEIs to cart
  </button>
 </div>
 </div>
 </div>
 );
}
