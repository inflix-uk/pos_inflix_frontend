const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const getAuthHeaders = (): HeadersInit => {
 const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
 return {
  "Content-Type": "application/json",
  Authorization: `Bearer ${token}`,
 };
};

export interface GeneralSettingsData {
 salesAutoSelectAccountEnabled: boolean;
 defaultSalesAccountId: string | null;
 defaultAccount?: { _id: string; name: string };
 retailModeEnabled?: boolean;
 /** When true, suppliers are not offered as accounts on Create Sales. */
 salesHideSuppliers?: boolean;
 allowNegativeStock?: boolean;
 /** When false, a sale never adds the account's balance or spends its store credit. */
 accountBalanceAtCheckoutEnabled?: boolean;
 adminTotpEnabled?: boolean;
 refundOtpThreshold?: number;
 updatedAtUtc?: string;
}

export async function getGeneralSettings(): Promise<{
 success: boolean;
 data?: GeneralSettingsData;
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general`, {
  method: "GET",
  headers: getAuthHeaders(),
 });
 return res.json();
}

export async function updateSalesAutoSelectAccount(body: {
 enabled: boolean;
 defaultSalesAccountId?: string | null;
}): Promise<{
 success: boolean;
 data?: GeneralSettingsData;
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general/sales-auto-select-account`, {
  method: "PUT",
  headers: getAuthHeaders(),
  body: JSON.stringify(body),
 });
 return res.json();
}

export async function updateSalesMode(body: {
 retailModeEnabled: boolean;
}): Promise<{
 success: boolean;
 data?: GeneralSettingsData;
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general/sales-mode`, {
  method: "PUT",
  headers: getAuthHeaders(),
  body: JSON.stringify(body),
 });
 return res.json();
}

export async function updateSalesHideSuppliers(body: {
 salesHideSuppliers: boolean;
}): Promise<{
 success: boolean;
 data?: GeneralSettingsData;
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general/sales-hide-suppliers`, {
  method: "PUT",
  headers: getAuthHeaders(),
  body: JSON.stringify(body),
 });
 return res.json();
}

export interface SalesVatSettings {
 vatRegistered: boolean;
 /** True when prices already include VAT; false when VAT is added on top. */
 vatPricesInclude: boolean;
 vatNumber: string;
}

/** Readable by anyone who can sell, unlike the full general settings. */
export async function getSalesVat(): Promise<{ success: boolean; data?: SalesVatSettings; message?: string }> {
 const res = await fetch(`${API_URL}/api/settings/general/sales-vat`, {
  method: "GET",
  headers: getAuthHeaders(),
 });
 return res.json();
}

export async function updateSalesVat(
 body: SalesVatSettings
): Promise<{ success: boolean; data?: SalesVatSettings; message?: string }> {
 const res = await fetch(`${API_URL}/api/settings/general/sales-vat`, {
  method: "PUT",
  headers: getAuthHeaders(),
  body: JSON.stringify(body),
 });
 return res.json();
}

export async function updateNegativeStock(body: {
 allowNegativeStock: boolean;
}): Promise<{
 success: boolean;
 data?: GeneralSettingsData;
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general/negative-stock`, {
  method: "PUT",
  headers: getAuthHeaders(),
  body: JSON.stringify(body),
 });
 return res.json();
}

export async function updateAccountBalanceAtCheckout(body: {
 accountBalanceAtCheckoutEnabled: boolean;
}): Promise<{
 success: boolean;
 data?: GeneralSettingsData;
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general/account-balance-at-checkout`, {
  method: "PUT",
  headers: getAuthHeaders(),
  body: JSON.stringify(body),
 });
 return res.json();
}

export async function updateRefundOtpThreshold(body: { refundOtpThreshold: number }): Promise<{
 success: boolean;
 data?: { refundOtpThreshold: number };
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general/refund-otp-threshold`, {
  method: "PUT",
  headers: getAuthHeaders(),
  body: JSON.stringify(body),
 });
 return res.json();
}

export async function setupAdminTotp(): Promise<{
 success: boolean;
 data?: { otpauthUrl: string; qrDataUrl: string; secret: string };
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general/2fa/setup`, {
  method: "POST",
  headers: getAuthHeaders(),
 });
 return res.json();
}

export async function verifyAndEnableAdminTotp(body: { code: string }): Promise<{
 success: boolean;
 data?: { adminTotpEnabled: boolean };
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general/2fa/verify-enable`, {
  method: "POST",
  headers: getAuthHeaders(),
  body: JSON.stringify(body),
 });
 return res.json();
}

export async function disableAdminTotp(body: { code?: string }): Promise<{
 success: boolean;
 data?: { adminTotpEnabled: boolean };
 message?: string;
}> {
 const res = await fetch(`${API_URL}/api/settings/general/2fa/disable`, {
  method: "POST",
  headers: getAuthHeaders(),
  body: JSON.stringify(body),
 });
 return res.json();
}
