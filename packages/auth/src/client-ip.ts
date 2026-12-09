import { headers } from "next/headers";

/**
 * The visitor's address, as a header to add to a server-to-server API call.
 *
 * Sign-in is done by each app's Next.js server (`authorize`, the next-auth
 * callbacks), so the API sees that server's address for every visitor, and a
 * per-address rate limit becomes one bucket shared by everybody. Forwarding the
 * address the Next.js server received lets the API tell visitors apart.
 *
 * The API only believes `X-Forwarded-For` from proxies it has been told to trust
 * (`TRUST_PROXY`); until then it keeps using the socket address and this header
 * is inert. Outside a request (no `headers()` available) it sends nothing.
 */
export async function clientIpHeaders(): Promise<Record<string, string>> {
  try {
    const incoming = await headers();
    const forwarded = incoming.get("x-forwarded-for")?.split(",")[0]?.trim();
    const ip = forwarded || incoming.get("x-real-ip")?.trim() || "";
    return ip && ip.length <= 64 ? { "X-Forwarded-For": ip } : {};
  } catch {
    return {};
  }
}
