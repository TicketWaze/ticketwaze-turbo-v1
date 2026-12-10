/**
 * IS A SIGNED-IN ADMIN REALLY SIGNED IN?
 *
 * The session cookie can outlive the API token behind it (revoked, signed out
 * from another device, the admin removed). The login and reset pages send a
 * signed-in admin to the dashboard; on the cookie alone that lands a dead
 * session on a 401, which sends it straight back to login. So they ask the API
 * first. Same idea as the shared check for the attendee and organisation apps
 * (@ticketwaze/auth) — kept as its own copy because the admin app deliberately
 * shares nothing with them.
 */

export type ApiSessionState = "valid" | "invalid" | "unknown";

const CHECK_TIMEOUT_MS = 2500;

/**
 * Asks the API whether an admin access token is still live. Only a 401 is a
 * verdict; a slow, failing or rate-limiting API is "unknown" and the cookie is
 * trusted, because logging an admin out for an API blink is the bug to avoid.
 */
export async function checkAdminApiSession(
  accessToken: unknown,
): Promise<ApiSessionState> {
  if (typeof accessToken !== "string" || accessToken === "") return "invalid";
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return "unknown";

  try {
    const response = await fetch(`${apiUrl}/admin/me`, {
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

