"use client";

import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { getSalesVat, updateSalesVat, type SalesVatSettings } from "./service/generalSettingsApi";

/** Settings → Sales: charge VAT on normal sales and print VAT invoices. */
export function SalesVatCard({ onMessage }: { onMessage: (m: { type: "success" | "error"; text: string }) => void }) {
 const [form, setForm] = useState<SalesVatSettings | null>(null);
 const [loadFailed, setLoadFailed] = useState(false);
 const [saving, setSaving] = useState(false);

 useEffect(() => {
 getSalesVat()
 .then((res) => (res.success && res.data ? setForm(res.data) : setLoadFailed(true)))
 .catch(() => setLoadFailed(true));
 }, []);

 const save = async () => {
 if (!form) return;
 setSaving(true);
 try {
 const res = await updateSalesVat(form);
 if (res.success && res.data) {
  setForm(res.data);
  onMessage({ type: "success", text: res.data.vatRegistered ? "VAT is on for new sales." : "VAT is off for new sales." });
 } else {
  onMessage({ type: "error", text: res.message || "Failed to save VAT settings." });
 }
 } catch {
 onMessage({ type: "error", text: "Failed to save VAT settings." });
 } finally {
 setSaving(false);
 }
 };

 const priceModes = [
 { include: true, title: "Prices include VAT", hint: "A £120 item costs £120. The invoice shows £100 + £20 VAT." },
 { include: false, title: "Add VAT on top", hint: "A £100 item costs £120. The invoice shows £100 + £20 VAT." },
 ];

 return (
 <div className="max-w-xl bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
 {!form ? (
  <div className="flex items-center gap-2 text-gray-500 py-2">
  {loadFailed ? "VAT settings could not be loaded." : (<><Loader2 className="h-5 w-5 animate-spin" /> Loading…</>)}
  </div>
 ) : (
  <>
  <div className="flex items-center justify-between gap-4">
  <div>
  <h2 className="text-lg font-medium text-gray-800">VAT on sales</h2>
  <p className="text-sm text-gray-500 mt-1">
   Turn on only if your business is VAT registered. New sales then work out VAT and print a VAT invoice. Earlier sales don&apos;t change.
  </p>
  </div>
  <button
  type="button"
  role="switch"
  aria-checked={form.vatRegistered}
  aria-label="VAT on sales"
  disabled={saving}
  onClick={() => setForm({ ...form, vatRegistered: !form.vatRegistered })}
  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
   form.vatRegistered ? "bg-orange-500" : "bg-gray-200"
  }`}
  >
  <span
   className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition ${
   form.vatRegistered ? "translate-x-5" : "translate-x-1"
   }`}
  />
  </button>
  </div>

  {form.vatRegistered && (
  <div className="mt-5 space-y-4">
  <label className="block">
   <span className="block text-sm font-medium text-gray-700 mb-1">VAT number</span>
   <input
   type="text"
   value={form.vatNumber}
   onChange={(e) => setForm({ ...form, vatNumber: e.target.value })}
   placeholder="GB123456789"
   className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
   />
   <span className="block text-xs text-gray-500 mt-1">Printed on every VAT invoice and receipt.</span>
  </label>
  <fieldset className="space-y-2">
   <legend className="text-sm font-medium text-gray-700 mb-1">Prices on Create Sales</legend>
   {priceModes.map((mode) => (
   <label key={mode.title} className="flex items-start gap-3 rounded-lg border border-gray-200 px-3 py-2 cursor-pointer hover:bg-gray-50">
    <input
    type="radio"
    name="vat-price-mode"
    checked={form.vatPricesInclude === mode.include}
    onChange={() => setForm({ ...form, vatPricesInclude: mode.include })}
    className="mt-1 accent-orange-500"
    />
    <span>
    <span className="block text-sm font-medium text-gray-800">{mode.title}</span>
    <span className="block text-xs text-gray-500">{mode.hint}</span>
    </span>
   </label>
   ))}
  </fieldset>
  <p className="text-sm text-gray-600 bg-gray-50 px-3 py-2 rounded-lg">
   Each item uses the tax option chosen on its purchase, for example Normal VAT or Marginal VAT. Items with no option are sold at 20%. Staff can change it on the order.
  </p>
  </div>
  )}

  <button
  type="button"
  onClick={save}
  disabled={saving}
  className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 bg-orange-500 text-white rounded-lg font-medium hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed"
  >
  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
  Save VAT settings
  </button>
  </>
 )}
 </div>
 );
}
