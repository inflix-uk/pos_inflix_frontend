"use client";

import { useEffect, useState } from "react";
import { getSalesVat } from "../../settings/sales/service/generalSettingsApi";

/**
 * Whether new sales charge VAT. Off until loaded and when it can't be loaded: the backend
 * refuses a sale whose total leaves out VAT it should have, so nothing is under-charged silently.
 */
export function useSalesVatSettings(enabled: boolean): { vatOn: boolean; pricesInclude: boolean } {
  const [settings, setSettings] = useState({ vatOn: false, pricesInclude: true });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    getSalesVat()
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setSettings({ vatOn: res.data.vatRegistered, pricesInclude: res.data.vatPricesInclude });
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [enabled]);
  return enabled ? settings : { vatOn: false, pricesInclude: true };
}
