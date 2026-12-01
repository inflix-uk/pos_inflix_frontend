"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, RefreshCw } from "lucide-react";
import { stockViewApi } from "../../../stock/view/services/stockViewApi";
import type { StockMovement, StockMovementSide } from "../../../stock/view/services/stockViewApi";
import { onInventoryEvent } from "@/lib/inventoryEvents";
import type { ProductTypeFilter } from "./ProductsPageHeader";

interface StockMovementPanelProps {
 locationId: string;
 locationName?: string;
 productType: ProductTypeFilter;
 /** Bump to reload after stock was edited on this page. */
 refreshKey?: number;
}

const SOURCE_LABELS: Record<string, string> = {
 purchases: "Purchases & trade-ins",
 customerReturns: "Customer returns",
 backFromSupplier: "Back from supplier",
 transfersIn: "Transfers in",
 adjustmentsIn: "Stock adjustments",
 quantityEditsIn: "Quantity edits",
 sales: "Sales",
 supplierReturns: "Returned to supplier",
 transfersOut: "Transfers out",
 adjustmentsOut: "Stock adjustments",
 quantityEditsOut: "Quantity edits",
};

function formatMoney(amount: number, currency: string): string {
 return new Intl.NumberFormat("en-GB", { style: "currency", currency: currency || "GBP" }).format(amount || 0);
}

function londonToday(): [number, number] {
 const [y, m] = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" }).split("-").map(Number);
 return [y, m];
}

/** First and last day of a month; offset -1 = last month. */
function monthRange(offset: number): { from: string; to: string } {
 const [y, m] = londonToday();
 const key = (d: Date) => d.toISOString().slice(0, 10);
 return { from: key(new Date(Date.UTC(y, m - 1 + offset, 1))), to: key(new Date(Date.UTC(y, m + offset, 0))) };
}

function Side({ title, side, currency, tone }: { title: string; side: StockMovementSide; currency: string; tone: "in" | "out" }) {
 const Icon = tone === "in" ? ArrowDownLeft : ArrowUpRight;
 const used = Object.entries(side.sources).filter(([, s]) => s.quantity !== 0);
 return (
 <div className="rounded-lg border border-gray-200 p-3 @[640px]:p-4">
 <div className="flex items-center justify-between gap-3">
  <span className={`inline-flex items-center gap-1.5 text-xs @[640px]:text-sm font-medium ${tone === "in" ? "text-green-700" : "text-red-700"}`}>
  <Icon className="h-4 w-4" />
  {title}
  </span>
  <span className="text-xs @[640px]:text-sm text-gray-500 tabular-nums">{side.quantity.toLocaleString("en-GB")} units</span>
 </div>
 <p className="mt-1 text-lg @[640px]:text-xl font-semibold text-gray-900 tabular-nums">{formatMoney(side.value, currency)}</p>
 {used.length > 0 && (
  <ul className="mt-2 space-y-0.5 border-t border-gray-100 pt-2 text-[11px] @[640px]:text-xs text-gray-500">
  {used.map(([key, s]) => (
  <li key={key} className="flex justify-between gap-3">
   <span>{SOURCE_LABELS[key] ?? key}</span>
   <span className="tabular-nums">{s.quantity.toLocaleString("en-GB")} · {formatMoney(s.value, currency)}</span>
  </li>
  ))}
  </ul>
 )}
 </div>
 );
}

/** Stock in / stock out for a custom date range and the branch picked in the filters above. */
export function StockMovementPanel({ locationId, locationName, productType, refreshKey = 0 }: StockMovementPanelProps) {
 const [from, setFrom] = useState("");
 const [to, setTo] = useState("");
 const [data, setData] = useState<StockMovement | null>(null);
 const [error, setError] = useState("");
 const [loading, setLoading] = useState(false);
 const requestRef = useRef(0);

 const load = useCallback(async () => {
 const requestId = ++requestRef.current;
 if (!from || !to) {
  setData(null);
  setError("");
  setLoading(false);
  return;
 }
 setLoading(true);
 const res = await stockViewApi.getStockMovement({ from, to, locationId, productType });
 // Ignore a slower response for dates or a branch that are no longer selected.
 if (requestId !== requestRef.current) return;
 setLoading(false);
 setData(res.success && res.data ? res.data : null);
 setError(res.success ? "" : res.message || "Failed to load stock in / out");
 }, [from, to, locationId, productType]);

 useEffect(() => { load(); }, [load, refreshKey]);
 useEffect(() => onInventoryEvent(() => { load(); }), [load]);

 const applyMonth = (offset: number) => {
 const r = monthRange(offset);
 setFrom(r.from);
 setTo(r.to);
 };

 const inputClass = "px-2.5 @[640px]:px-3 py-1.5 @[640px]:py-2 border border-gray-200 rounded-lg text-xs @[640px]:text-sm focus:ring-2 focus:ring-orange-500 focus:border-orange-500 bg-white";
 const buttonClass = "px-3 py-1.5 @[640px]:py-2 border border-gray-200 rounded-lg text-xs @[640px]:text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors";
 const labelClass = "block text-[10px] @[640px]:text-xs font-medium text-gray-500 uppercase tracking-wider mb-1";

 return (
 <section aria-label="Stock in and out" className="mb-4 @[640px]:mb-6 p-3 @[640px]:p-4 bg-white rounded-lg border border-gray-200">
 <div className="flex flex-wrap items-end gap-2 @[640px]:gap-3">
  <div className="mr-2">
  <h2 className="text-sm @[640px]:text-base font-semibold text-gray-800">Stock in / out</h2>
  <p className="text-[11px] @[640px]:text-xs text-gray-500">{locationId ? locationName || "Selected location" : "All locations"}</p>
  </div>
  <div>
  <label htmlFor="stock-movement-from" className={labelClass}>From</label>
  <input id="stock-movement-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
  </div>
  <div>
  <label htmlFor="stock-movement-to" className={labelClass}>To</label>
  <input id="stock-movement-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={inputClass} />
  </div>
  <button type="button" onClick={() => applyMonth(0)} className={buttonClass}>This month</button>
  <button type="button" onClick={() => applyMonth(-1)} className={buttonClass}>Last month</button>
  {(from || to) && (
  <button type="button" onClick={() => { setFrom(""); setTo(""); }} className={buttonClass}>Clear</button>
  )}
  {loading && <RefreshCw className="h-4 w-4 mb-2 animate-spin text-gray-400" aria-label="Loading" />}
 </div>
 {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
 {data && (
  <div className={loading ? "opacity-60" : ""}>
  <div className="mt-3 grid grid-cols-1 @[640px]:grid-cols-2 gap-3">
  <Side title="Stock in" side={data.stockIn} currency={data.currency} tone="in" />
  <Side title="Stock out" side={data.stockOut} currency={data.currency} tone="out" />
  </div>
  <p className="mt-2 text-[11px] @[640px]:text-xs text-gray-500">
  Values are at cost price. Uses the location and product type filters only.
  {data.unitsWithoutCost > 0 && ` ${data.unitsWithoutCost.toLocaleString("en-GB")} unit(s) have no cost recorded and count as £0.`}
  </p>
  </div>
 )}
 </section>
 );
}
