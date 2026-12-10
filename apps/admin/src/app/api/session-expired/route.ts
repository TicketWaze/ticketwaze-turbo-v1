import { NextRequest, NextResponse } from "next/server";
import { checkAdminApiSession } from "@/lib/sessionCheck";
import { routing } from "@/i18n/routing";
import { auth, signOut } from "@/lib/auth";

/**
 * WHERE A DEAD SESSION IS THROWN OUT.
 *
 * The sign-in and register pages send a signed-in visitor back into the app,
 * but only after asking the API whether the session's token is still live (see
 * proxy.ts). When the API has refused it, the visitor is sent here to be signed
 * out properly — through Auth.js, so the cookie is cleared exactly as it was set
 * (domain, chunks), which clearing it from the proxy cannot do: Auth.js writes
 * the old cookie back after the proxy returns — and then on to the page they
 * asked for, marked `session=expired` so the proxy does not try again.
 *
 * It re-checks the token itself and only signs out a session the API has
 * refused, so opening this URL cannot sign anyone out of a live session.
 */

/** The admin sign-in page to land on: this app's own /auth/ pages only. */
function authPagePath(raw: string | null): string {
  const fallback = `/${routing.defaultLocale}/auth/login`;
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return fallback;
  }
  let url: URL;
  try {
    url = new URL(raw, "http://localhost");
  } catch {
    return fallback;
  }
  const [, first, second] = url.pathname.split("/");
  const isAuthPage = (routing.locales as readonly string[]).includes(first)
    ? second === "auth"
    : first === "auth";
  if (!isAuthPage) return fallback;
  url.searchParams.delete("session");
  return url.pathname + url.search;
}

export async function GET(request: NextRequest) {
  const target = authPagePath(request.nextUrl.searchParams.get("next"));

  const session = await auth();
  const accessToken = (session?.user as { accessToken?: string } | undefined)
    ?.accessToken;
  if (session && (await checkAdminApiSession(accessToken)) === "invalid") {
    const expired = new URL(target, "http://localhost");
    expired.searchParams.set("session", "expired");
    await signOut({ redirectTo: expired.pathname + expired.search });
  }

  // A live session (the page will send it on into the app) or none at all.
  return NextResponse.redirect(new URL(target, request.nextUrl.origin));
}
