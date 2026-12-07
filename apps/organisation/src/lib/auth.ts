/* eslint-disable @typescript-eslint/no-explicit-any */
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { cookies } from "next/headers";
import { GOOGLE_SIGNUP_COOKIE } from "./googleSignupIntent";
import {
  assertNoMfa,
  assertVerified,
  clientIpHeaders,
  verifyMfaLogin,
  needsRefresh,
  readJsonBody,
  refreshApiTokens,
  revokeApiSession,
  sharedSessionCookies,
} from "@ticketwaze/auth";

/**
 * Every login request from this app announces which door it is knocking on.
 * The API refuses an organisation-app sign-in whose organisations are all
 * suspended, while leaving the same person's attendee account alone — it can
 * only draw that line if it knows where the request came from.
 */
const LOGIN_CONTEXT = "organisation" as const;

/**
 * Auth.js discards the message of an error thrown inside `authorize` and
 * reports a bare `CredentialsSignin` — which is how a suspended organisation
 * would otherwise reach the login page as "wrong password". A subclass is the
 * supported way through: its `code` survives to the client, so the page can
 * render the real reason in the user's own language.
 */
class OrganisationSuspendedError extends CredentialsSignin {
  code = "organisation_suspended";
}

type MembershipContextResponse = {
  status?: string;
  organisation?: {
    isSuspended?: boolean;
    myRole?: unknown;
    myPermissions?: unknown;
  };
};

async function refreshAccessToken(token: Record<string, unknown>) {
  const refreshed = await refreshApiTokens(token);
  if (!refreshed || refreshed.error) return refreshed;

  /**
   * Re-read the active organisation's membership context.
   *
   * myRole/myPermissions are seeded once at login and otherwise only change
   * when the user switches organisation, so granting someone a permission had
   * no effect on their session until they logged out — for up to the 30-day
   * refresh-token lifetime. Refreshing here bounds that to one access-token
   * period. The endpoint is Redis-cached server-side, and this runs only when
   * the access token is close to expiry, so it is not a per-request cost.
   *
   * Failure is non-fatal: a refreshed access token is worth keeping even if
   * the permission re-read fails, so the previous context carries over.
   */
  const activeOrganisation = token.activeOrganisation as
    | (Record<string, unknown> & { organisationId?: string })
    | null
    | undefined;
  if (!activeOrganisation?.organisationId) return refreshed;

  try {
    const meRes = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/organisations/${activeOrganisation.organisationId}/me`,
      {
        headers: {
          Authorization: `Bearer ${refreshed.accessToken}`,
          Accept: "application/json",
        },
      },
    );
    const meData = await readJsonBody<MembershipContextResponse>(meRes);
    if (meData?.status === "success" && meData.organisation) {
      // Suspension can land mid-session. The session is shared with the
      // website and the attendee app now, so it is NOT cleared — that would
      // sign the user out of all three. Dropping the organisation instead
      // sends the proxy to onboarding, which explains the suspension.
      if (meData.organisation.isSuspended) {
        return { ...refreshed, activeOrganisation: null };
      }
      return {
        ...refreshed,
        activeOrganisation: {
          ...activeOrganisation,
          myRole: meData.organisation.myRole ?? null,
          myPermissions: meData.organisation.myPermissions ?? [],
        },
      };
    }
  } catch {
    // Keep the context we already have.
  }
  return refreshed;
}

const nextAuthResult = NextAuth({
  // Shared with the website and the attendee app: see @ticketwaze/auth.
  cookies: sharedSessionCookies(),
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
          redirect_uri: `${process.env.NEXT_PUBLIC_ORGANISATION_URL}/api/auth/callback/google`,
        },
      },
    }),
    Credentials({
      credentials: {
        email: {},
        password: {},
        googleIdToken: {},
        // Email 2FA, second step: the challenge from the first and the code.
        challengeId: {},
        code: {},
      },
      authorize: async (credentials) => {
        if (credentials.challengeId) {
          const data = await verifyMfaLogin(
            credentials.challengeId,
            credentials.code,
          );
          return data.user;
        }
        if (credentials.googleIdToken) {
          const response = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/auth/login/google`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(await clientIpHeaders()),
              },
              body: JSON.stringify({
                idToken: credentials.googleIdToken as string,
                // Same as the redirect flow below: new Google users get an account.
                noCreate: false,
                context: LOGIN_CONTEXT,
              }),
            },
          );
          const data = await response.json();
          if (data.code === "ORGANISATION_SUSPENDED") {
            throw new OrganisationSuspendedError();
          }
          if (data.status !== "success") {
            throw new Error(data.message || "Google sign-in failed");
          }
          return { ...data.user, id: data.user.userId };
        }

        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/auth/login`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(await clientIpHeaders()),
            },
            body: JSON.stringify({
              email: credentials.email,
              password: credentials.password,
              context: LOGIN_CONTEXT,
            }),
          },
        );

        const data = await response.json();
        if (data.code === "ORGANISATION_SUSPENDED") {
          throw new OrganisationSuspendedError();
        }
        // 2FA account: no session yet — the page asks for the emailed code.
        assertNoMfa(data);
        // Never-confirmed email: a fresh code was emailed; the page asks for it.
        assertVerified(data);
        if (data.status !== "success") {
          throw new Error(data.message || "Invalid credentials");
        }
        return data.user;
      },
    }),
  ],
  pages: {
    signIn: "/auth/login",
    error: "/auth/login",
  },
  events: {
    // Best-effort: revoke the API token too, never blocks signing out.
    async signOut(message) {
      await revokeApiSession("/auth/logout", "GET", "token" in message ? message.token : null);
    },
  },
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google") {
        // A Google address without an account gets one, from the login page
        // as from the register page: onboarding then sends the new organizer
        // to the organisation name step and the set-up. The register page's
        // mark only decides where a failure is reported. Read once, cleared.
        const jar = await cookies();
        const signup = jar.get(GOOGLE_SIGNUP_COOKIE)?.value === "1";
        if (signup) jar.delete(GOOGLE_SIGNUP_COOKIE);
        const errorPage = signup ? "/auth/register" : "/auth/login";
        try {
          const res = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/auth/login/google`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(await clientIpHeaders()),
              },
              body: JSON.stringify({
                idToken: account.id_token,
                noCreate: false,
                context: LOGIN_CONTEXT,
              }),
            },
          );
          const data = await res.json();
          if (data.code === "ORGANISATION_SUSPENDED") {
            return `${errorPage}?error=organisation_suspended`;
          }
          if (data.status !== "success") {
            // Returning a URL rather than throwing: Auth.js turns a thrown
            // error into a bare `AccessDenied` code and discards the message.
            // A stable code travels instead of the API's English sentence, so
            // the page can render the notice in the user's language.
            return `${errorPage}?error=google_failed`;
          }
          Object.assign(user, {
            ...data.user,
            id: data.user.userId,
          });
          return true;
        } catch {
          return `${errorPage}?error=google_failed`;
        }
      }
      return true;
    },

    async jwt({ token, user, trigger, session }) {
      // First login — seed all fields from the API response
      if (user) {
        const customUser =
          user as unknown as import("@ticketwaze/typescript-config").User;
        token = { ...token, ...customUser };
        token.activeOrganisation = customUser.organisations?.[0] ?? null;
        return token;
      }

      // Manual update() call (e.g. switching active organisation)
      if (trigger === "update" && session?.activeOrganisation) {
        const next = session.activeOrganisation;
        const current = token.activeOrganisation as
          | Record<string, unknown>
          | null
          | undefined;
        // Same organisation, updated details (profile, logo, currency): a
        // copy straight from the API carries no role, permissions or plan, so
        // keep the ones the session has rather than locking the member out of
        // every permission-gated button until the next refresh. Switching to
        // another organisation replaces everything, as before.
        const sameOrganisation =
          current?.organisationId &&
          current.organisationId === next.organisationId;
        token.activeOrganisation = sameOrganisation
          ? {
              ...next,
              myRole: next.myRole ?? current.myRole,
              myPermissions: next.myPermissions ?? current.myPermissions,
              membershipTier: next.membershipTier ?? current.membershipTier,
            }
          : next;
        return token;
      }

      /**
       * A session started on the website or the attendee app (they share it)
       * never chose an organisation. Pick one the way this app's own login
       * does — the first that is not suspended — from the organisations every
       * login already returns with their role and permissions. `undefined` is
       * the only trigger: `null` means "looked, found none", and the proxy then
       * sends the user to onboarding to create, join or be told why.
       */
      if (token.activeOrganisation === undefined) {
        const organisations = Array.isArray(token.organisations)
          ? (token.organisations as { isSuspended?: boolean }[])
          : [];
        token.activeOrganisation =
          organisations.find((organisation) => !organisation.isSuspended) ??
          null;
      }

      // Old session (before this update) has no accessTokenExpires — leave it alone
      if (!token.accessTokenExpires) {
        return token;
      }

      if (!needsRefresh(token)) {
        return token;
      }

      return refreshAccessToken(token as Record<string, unknown>);
    },

    async session({ session, token }) {
      session.user = token as any;
      session.activeOrganisation = (token as any).activeOrganisation ?? null;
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
