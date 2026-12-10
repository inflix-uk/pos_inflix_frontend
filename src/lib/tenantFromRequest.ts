import type { NextRequest } from "next/server";

/** Domain the shops live under: https://<shop>.<domain>. One value for every shop. */
export const TENANT_DOMAIN = (process.env.NEXT_PUBLIC_TENANT_DOMAIN || "inflix.uk").toLowerCase();

const RESERVED = new Set(["www", "api", "platform", "admin", "app", "posbackendapi"]);

/**
 * Shop for a server-side Next.js route handler, from the request host.
 * "acme.inflix.uk" and "www.acme.inflix.uk" -> "acme". Anything else -> undefined.
 */
export function tenantIdFromRequest(req: NextRequest): string | undefined {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "")
    .split(",")[0]
    .split(":")[0]
    .trim()
    .toLowerCase();
  if (!host.endsWith(`.${TENANT_DOMAIN}`)) return undefined;
  let sub = host.slice(0, -(TENANT_DOMAIN.length + 1));
  if (sub.startsWith("www.")) sub = sub.slice(4);
  if (!sub || sub.includes(".") || RESERVED.has(sub)) return undefined;
  return sub;
}

/**
 * Headers that tell the backend which shop a server-to-server call is for.
 * The backend checks X-Tenant-Id against Origin and the login token, so this cannot cross shops.
 */
export function tenantHeaders(tenantId?: string): Record<string, string> {
  if (!tenantId) return {};
  return { "X-Tenant-Id": tenantId, Origin: `https://${tenantId}.${TENANT_DOMAIN}` };
}
