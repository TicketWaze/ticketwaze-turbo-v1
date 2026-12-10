import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";
import { auth } from "@/lib/auth";
import type { NextRequest } from "next/server";
import { checkAdminApiSession } from "@/lib/sessionCheck";

// Create the intl middleware first
const intlMiddleware = createMiddleware(routing);

export default auth(async (req) => {
  // First, let next-intl handle locale detection and redirection
  const intlResponse = intlMiddleware(req as NextRequest);

  // Extract locale from pathname
  const pathnameLocale = req.nextUrl.pathname.split("/")[1];
  const locale = routing.locales.includes(pathnameLocale as "en" | "fr")
    ? pathnameLocale
    : routing.defaultLocale;

  // Then check authentication - req.auth is available in the Auth.js callback
  const onAuthPage = req.nextUrl.pathname.startsWith(`/${locale}/auth/`);
  if (!req.auth && !onAuthPage) {
    const newUrl = new URL(`/${locale}/auth/login`, req.nextUrl.origin);
    return Response.redirect(newUrl);
  }

  // A signed-in admin has nothing to do on sign-in or reset. /auth/join stays
  // open: an invitation link may be opened in a browser signed in as someone
  // else, and accepting it replaces that session.
  const sessionExpired =
    (req.auth as { error?: string } | null)?.error === "AccessTokenExpired";
  if (
    req.auth &&
    !sessionExpired &&
    // `session` marks a page that has just thrown out a dead session.
    !req.nextUrl.searchParams.has("session") &&
    /^\/(en|fr)\/auth\/(login|reset)\/?$/.test(req.nextUrl.pathname)
  ) {
    // The cookie says signed in; the API has the last word. A token it has
    // revoked or no longer knows is a dead session: sign it out and show the
    // page, instead of sending the admin into a 401 that sends them back
    // here. If the API cannot be asked, the cookie is trusted.
    const accessToken = (req.auth as { user?: { accessToken?: string } }).user
      ?.accessToken;
    if ((await checkAdminApiSession(accessToken)) === "invalid") {
      // Signed out through Auth.js, which clears the cookie the way it set it,
      // and on to this same page. See api/session-expired.
      const signOutUrl = new URL("/api/session-expired", req.nextUrl.origin);
      signOutUrl.searchParams.set(
        "next",
        req.nextUrl.pathname + req.nextUrl.search,
      );
      return Response.redirect(signOutUrl);
    }

    return Response.redirect(new URL(`/${locale}/analytics`, req.nextUrl.origin));
  }

  return intlResponse;
});

export const config = {
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
