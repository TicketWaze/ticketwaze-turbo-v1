import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { headers } from "next/headers";

/**
 * The visitor's address for the API's per-address limits: this app signs admins
 * in from its own server, so without it every admin shares one address. Inert
 * unless the API is configured to trust the proxy (TRUST_PROXY).
 */
async function clientIpHeaders(): Promise<Record<string, string>> {
  try {
    const incoming = await headers();
    const ip =
      incoming.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      incoming.get("x-real-ip")?.trim();
    return ip && ip.length <= 64 ? { "X-Forwarded-For": ip } : {};
  } catch {
    return {};
  }
}

/**
 * A refusal from the API, surfaced to the page as `result.code` (e.g.
 * INVALID_CODE, CODE_EXPIRED, INVITATION_EXPIRED) so it can show the right
 * message instead of a generic failure.
 */
class AdminAuthError extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

/**
 * POSTs to an admin auth endpoint that answers with `{ admin }` (a session),
 * and turns any other answer into an AdminAuthError. Runs on this app's
 * server, so the API throttles these routes per account, not per IP.
 */
async function adminSession(path: string, body: Record<string, unknown>) {
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await clientIpHeaders()),
    },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (response?.status === 429) throw new AdminAuthError("TOO_MANY_ATTEMPTS");
  const data = await response?.json().catch(() => null);
  if (data?.status !== "success" || !data.admin) {
    throw new AdminAuthError(
      String(data?.code ?? (data?.status === "same" ? "SAME_PASSWORD" : "FAILED")),
    );
  }
  return { ...data.admin, id: data.admin.adminId };
}

const field = (value: unknown) => (typeof value === "string" ? value : "");

type JwtToken = Record<string, unknown>;

/** Whether the access token is within a minute of expiring (milliseconds). */
function needsRefresh(token: JwtToken) {
  const expires = token.accessTokenExpires;
  return typeof expires !== "number" || Date.now() >= expires - 60_000;
}

/**
 * Swap the refresh token for a new pair. The API keeps the presented refresh
 * token alive for a short grace window, so two requests refreshing at the same
 * moment both succeed.
 *
 * Only a refused refresh token (401) ends the session. A network error or a
 * rate limit keeps the session and is retried on the next request: logging an
 * admin out because the API blinked is the bug this replaces.
 */
async function refreshAdminTokens(token: JwtToken): Promise<JwtToken> {
  if (typeof token.refreshToken !== "string" || !token.refreshToken) {
    // A session from before refresh tokens existed: it cannot be renewed.
    return { ...token, error: "AccessTokenExpired" as const };
  }
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/admin/refresh`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token.refreshToken}`,
        Accept: "application/json",
      },
    });
    if (res.status === 401) {
      return { ...token, error: "AccessTokenExpired" as const };
    }
    const data = await res.json().catch(() => null);
    if (!res.ok || data?.status !== "success" || !data.admin?.accessToken) {
      return { ...token, error: "RefreshAccessTokenError" as const };
    }
    // Role and permissions come back fresh, so a change made by the Owner
    // reaches a signed-in admin within one access-token period.
    return {
      ...token,
      ...data.admin,
      id: data.admin.adminId,
      error: undefined,
    };
  } catch {
    return { ...token, error: "RefreshAccessTokenError" as const };
  }
}

/**
 * The admin session is deliberately NOT the shared Ticketwaze session (see
 * @ticketwaze/auth): an attendee or organiser sign-in must never open the
 * admin dashboard. Its own cookie name keeps it apart — Auth.js derives the
 * encryption key from the name, so neither cookie can be read as the other —
 * and it stays host-only, with no parent domain. Give this app its own
 * AUTH_SECRET as well, so the separation does not rest on the name alone.
 */
const useSecureCookies = (process.env.AUTH_URL ?? "").startsWith("https://");

const nextAuthResult = NextAuth({
  cookies: {
    sessionToken: {
      name: `${useSecureCookies ? "__Secure-" : ""}ticketwaze.admin.session-token`,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: useSecureCookies,
      },
    },
  },
  // Matches the API's 30-day refresh token. The cookie slides forward while the
  // admin is active; the API still checks the access token every 15 minutes.
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },

  jwt: {
    maxAge: 30 * 24 * 60 * 60,
  },

  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
      authorization: {
        params: {
          redirect_uri: `${process.env.NEXT_PUBLIC_ADMIN_URL}/api/auth/callback/google`,
        },
      },
    }),
    // Password sign-in, second step: the 6-digit code emailed by
    // POST /auth/admin/login (the page calls that one directly).
    Credentials({
      id: "admin-code",
      credentials: { email: {}, otp: {} },
      authorize: (credentials) =>
        adminSession("/auth/admin/verify-otp", {
          email: field(credentials.email).toLowerCase(),
          otp: field(credentials.otp),
        }),
    }),
    // /auth/join: accept an invitation by choosing a password.
    Credentials({
      id: "admin-invitation",
      credentials: { token: {}, password: {}, password_confirmation: {} },
      authorize: (credentials) =>
        adminSession(
          `/auth/admin/invitation/${encodeURIComponent(field(credentials.token))}`,
          {
            password: field(credentials.password),
            password_confirmation: field(credentials.password_confirmation),
          },
        ),
    }),
    // Reset password, last step: the new password, signed straight in.
    Credentials({
      id: "admin-reset",
      credentials: {
        email: {},
        resetToken: {},
        password: {},
        password_confirmation: {},
      },
      authorize: (credentials) =>
        adminSession("/auth/admin/forgot-password/reset", {
          email: field(credentials.email).toLowerCase(),
          resetToken: field(credentials.resetToken),
          password: field(credentials.password),
          password_confirmation: field(credentials.password_confirmation),
        }),
    }),
  ],

  pages: {
    signIn: "/auth/login",
    error: "/auth/login",
  },

  events: {
    // Best-effort: revoke the admin's API token too, never blocks signing out.
    async signOut(message) {
      const token = "token" in message ? message.token : null;
      const accessToken = token?.accessToken;
      if (typeof accessToken !== "string" || !accessToken) return;
      try {
        await fetch(`${process.env.NEXT_PUBLIC_API_URL}/admin/auth/logout`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          // Also ends the refresh token, so this session cannot be revived.
          body: JSON.stringify({ refreshToken: token?.refreshToken ?? null }),
          signal: AbortSignal.timeout(3000),
        });
      } catch {}
    },
  },

  callbacks: {
    /**
     * SIGN-IN CALLBACK
     * Full-page google redirect flow: exchange the id_token from Google for an
     * admin session against the admin-only endpoint (enforces @ticketwaze.com).
     */
    async signIn({ user, account }) {
      if (account?.provider === "google") {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/auth/admin/login/google`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(await clientIpHeaders()),
            },
            body: JSON.stringify({ idToken: account.id_token }),
          },
        );
        const data = await res.json().catch(() => null);
        if (data?.status !== "success") {
          // Back to the sign-in page with a code it can explain, e.g.
          // NOT_INVITED or DOMAIN_NOT_ALLOWED (next-intl adds the locale).
          const code =
            res.status === 429 ? "TOO_MANY_ATTEMPTS" : (data?.code ?? "GOOGLE_FAILED");
          return `/auth/login?error=${encodeURIComponent(code)}`;
        }
        Object.assign(user, { ...data.admin, id: data.admin.adminId });
      }
      return true;
    },

    /**
     * JWT CALLBACK
     */
    async jwt({ token, user, trigger, session }) {
      // First login: the API sent the token pair and the access token's expiry.
      if (user) {
        return { ...token, ...user };
      }

      // Manual update() call. Credentials only ever come from a login or a
      // refresh, never from the page.
      if (trigger === "update" && session?.user) {
        const {
          accessToken: _a,
          refreshToken: _r,
          accessTokenExpires: _e,
          error: _x,
          ...safe
        } = session.user as unknown as Record<string, unknown>;
        return { ...token, ...safe };
      }

      // Already ended (a refresh was refused): stay ended.
      if (token.error === "AccessTokenExpired") return token;

      // The access token lives 15 minutes; renew it a minute early.
      if (needsRefresh(token)) {
        return refreshAdminTokens(token as JwtToken);
      }

      return token;
    },

    /**
     * SESSION CALLBACK
     */
    async session({ session, token }) {
      // The refresh token stays in the encrypted cookie, server side: page
      // scripts get the 15-minute access token and never the 7-day one.
      const { refreshToken: _refreshToken, ...visible } = token as Record<
        string,
        unknown
      >;
      session.user = visible as unknown as never;
      if (token.error) {
        (session as unknown as Record<string, unknown>).error = token.error;
      }
      return session;
    },

    redirect({ url, baseUrl }) {
      // Prevent open redirects: allow only relative paths or same-origin URLs.
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      try {
        if (new URL(url).origin === baseUrl) return url;
      } catch {}
      return baseUrl;
    },
  },
});

export const handlers: typeof nextAuthResult.handlers = nextAuthResult.handlers;
export const signIn: typeof nextAuthResult.signIn = nextAuthResult.signIn;
export const signOut: typeof nextAuthResult.signOut = nextAuthResult.signOut;
export const auth: typeof nextAuthResult.auth = nextAuthResult.auth;
