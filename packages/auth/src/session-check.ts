/**
 * IS A SIGNED-IN VISITOR REALLY SIGNED IN?
 *
 * The session cookie and the API token behind it do not live and die together.
 * The cookie says "signed in" for up to 30 days; the token can be gone sooner
 * (revoked, signed out from another device, the account removed). The sign-in
 * and register pages send a signed-in visitor back to the app, and doing that
 * on the cookie alone sends someone whose token is dead into a 401 — which
 * sends them straight back to the sign-in page. So the pages ask the API first.
 *
 * Kept free of next-auth so any app's proxy can import it cheaply.
 */

export type ApiSessionState =
  /** The API accepted the token. */
  | "valid"
  /** The API refused it: the session is dead whatever the cookie says. */
  | "invalid"
  /**
   * Could not tell — the API is slow, down or rate limiting, or does not have
   * the check yet. Treated as signed in: logging someone out because the API
   * blinked is worse than the redirect a dead token would have caused.
   */
  | "unknown";

/** A sign-in page must not hang on the API; past this the answer is "unknown". */
const CHECK_TIMEOUT_MS = 2500;

/**
 * Asks the API whether an access token is still live.
 *
 * `path` is a cheap authenticated GET: `/auth/session` for attendees and
 * organisers, `/admin/me` for admins. Only a 401 is a verdict; anything else
 * that is not a success is "unknown".
 */
export async function checkApiSession(
  accessToken: unknown,
  path = "/auth/session",
): Promise<ApiSessionState> {
  // A cookie with no token in it cannot be used for anything.
  if (typeof accessToken !== "string" || accessToken === "") return "invalid";
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return "unknown";

  try {
    const response = await fetch(`${apiUrl}${path}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    if (response.ok) return "valid";
    if (response.status === 401) return "invalid";
    return "unknown";
  } catch {
    return "unknown";
  }
}

