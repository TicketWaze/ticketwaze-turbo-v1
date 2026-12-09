// hooks/useAuthInterceptor.ts
import { useEffect } from "react";
import { getSession, signOut } from "next-auth/react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

/**
 * The API access token lives 15 minutes and is renewed with the refresh token
 * when the server handles a request. A tab left open for a while therefore
 * holds an expired token, and the next call from the browser answers 401 even
 * though the login itself is fine. Signing out on that 401 logged admins out
 * for no reason, and so did a 401 from anything that is not our API.
 *
 * Instead: only calls to our own API count; ask Auth.js for the session (which
 * renews the token), then repeat the request once with the new token. Only a
 * dead session signs out. One renewal is shared by every request that fails at
 * the same moment.
 */
let renewing: Promise<string | null | undefined> | null = null;

function renewAccessToken() {
  renewing ??= getSession()
    .then((session) => {
      if (!session) return null;
      const user = session.user as unknown as {
        accessToken?: string;
        error?: string;
      };
      // A refused refresh token is a dead session.
      if (user?.error === "AccessTokenExpired") return null;
      return user?.accessToken ?? null;
    })
    // A network blip is not a dead session: keep the admin where they are.
    .catch(() => undefined)
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

export function useAuthInterceptor() {
  useEffect(() => {
    const originalFetch = window.fetch;
    let signingOut = false;

    window.fetch = async (input, init) => {
      const url = requestUrl(input);
      const isApiCall =
        API_URL !== "" &&
        url.startsWith(API_URL) &&
        // A 401 from the sign-in endpoints means a wrong code or password, not
        // an expired session.
        !url.startsWith(`${API_URL}/auth/`);

      // A copy to repeat with a fresh token; a body can only be read once.
      let retry: Request | null = null;
      if (isApiCall) {
        try {
          retry = new Request(input, init).clone();
        } catch {
          retry = null;
        }
      }

      const response = await originalFetch(input, init);
      if (response.status !== 401 || !isApiCall) return response;

      const sentToken = (retry?.headers.get("Authorization") ?? "").replace(
        /^Bearer\s+/i,
        "",
      );
      const freshToken = await renewAccessToken();

      // Renewal failed for a transient reason: hand back the 401 and stay.
      if (freshToken === undefined) return response;

      if (freshToken && freshToken !== sentToken && retry) {
        retry.headers.set("Authorization", `Bearer ${freshToken}`);
        const second = await originalFetch(retry);
        if (second.status !== 401) return second;
      } else if (freshToken) {
        // The session is alive but this call still isn't allowed.
        return response;
      }

      // No session left (the refresh token was refused), or the new token was
      // refused too: sign out once.
      if (!signingOut) {
        signingOut = true;
        await signOut({
          redirect: true,
          redirectTo: `${process.env.NEXT_PUBLIC_ADMIN_URL}/auth/login`,
        });
      }
      return response;
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, []);
}
