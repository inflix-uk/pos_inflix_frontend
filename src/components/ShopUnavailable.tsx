"use client";

import { useEffect, useState } from "react";
import { Mail, Store, PauseCircle, CheckCircle2 } from "lucide-react";

const INFLIX_EMAIL = "hello@inflix.co.uk";

const FEATURES = [
  "Repairs with tracking, labels and customer updates",
  "Stock, IMEI and serial tracking across locations",
  "Fast sales, invoices and receipts",
  "Reports, takings and stock transfers",
];

/**
 * Shown instead of the login form when this subdomain is not a live shop.
 * - not_found: nobody has this address yet, so treat the visitor as a lead.
 * - suspended: an existing customer whose account is paused.
 */
export default function ShopUnavailable({ kind }: { kind: "not_found" | "suspended" }) {
  const [host, setHost] = useState("");
  useEffect(() => setHost(window.location.hostname), []);

  if (kind === "suspended") {
    const mailto = `mailto:${INFLIX_EMAIL}?subject=${encodeURIComponent(`Account paused: ${host}`)}`;
    return (
      <div className="text-center">
        <div className="mx-auto w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center mb-5">
          <PauseCircle className="w-9 h-9 text-amber-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">This account is paused</h1>
        <p className="text-gray-600 mt-3 leading-relaxed">
          Access to <span className="font-medium text-gray-800">{host || "this store"}</span>{" "}is temporarily paused.
          Your data is safe. Get in touch and we&apos;ll get you back up and running.
        </p>
        <a
          href={mailto}
          className="mt-8 w-full inline-flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-medium py-3 px-4 rounded-lg transition-colors"
        >
          <Mail className="w-4 h-4" /> Contact {INFLIX_EMAIL}
        </a>
      </div>
    );
  }

  const mailto =
    `mailto:${INFLIX_EMAIL}?subject=${encodeURIComponent("Inflix POS for my store")}` +
    `&body=${encodeURIComponent(`Hi Inflix,\n\nI'd like Inflix POS for my store${host ? ` (${host})` : ""}.\n\nStore name:\nPhone:\nNumber of locations:\n\nThanks`)}`;

  return (
    <div>
      <div className="text-center">
        <div className="mx-auto w-16 h-16 bg-orange-500 rounded-2xl flex items-center justify-center mb-5">
          <Store className="w-9 h-9 text-white" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">This store isn&apos;t set up yet</h1>
        <p className="text-gray-600 mt-3 leading-relaxed">
          <span className="font-medium text-gray-800">{host || "This address"}</span>{" "}isn&apos;t on Inflix POS yet.
          Want it for your store? We&apos;ll have you selling in a day.
        </p>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-6 mt-8">
        <ul className="space-y-3">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-start gap-3 text-sm text-gray-700">
              <CheckCircle2 className="w-5 h-5 text-orange-500 shrink-0" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
        <a
          href={mailto}
          className="mt-6 w-full inline-flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-medium py-3 px-4 rounded-lg transition-colors"
        >
          <Mail className="w-4 h-4" /> Get Inflix POS for your store
        </a>
        <p className="mt-3 text-center text-sm text-gray-500">
          or email{" "}
          <a href={`mailto:${INFLIX_EMAIL}`} className="text-orange-500 hover:text-orange-600 font-medium">
            {INFLIX_EMAIL}
          </a>
        </p>
      </div>

      <p className="mt-6 text-center text-xs text-gray-500">
        Already an Inflix customer? Check the web address you were given.
      </p>
    </div>
  );
}
