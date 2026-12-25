/**
 * PostHog behind our own address: the route `tw-relay` of each site.
 *
 * The name says nothing on purpose: blockers look for words like "analytics".
 * It must also stay out of each `proxy.ts` matcher, which would otherwise take
 * it for a page and send it to a language.
 *
 * Not a rewrite in `next.config.ts`, which would hand PostHog every cookie of
 * the site, the session included. Only what is listed here goes through.
 */
export const RELAY = "/tw-relay";

const EVENTS =
  process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
const FILES = "https://us-assets.i.posthog.com";
const ASKED = [
  "content-type",
  "user-agent",
  "accept",
  "origin",
  "x-forwarded-for",
];
const ANSWERED = ["content-type", "cache-control", "etag"];

const pick = (from: Headers, names: string[]) => {
  const kept = new Headers();
  for (const name of names) {
    const value = from.get(name);
    if (value) kept.set(name, value);
  }
  return kept;
};

export async function relay(request: Request): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const path = pathname.slice(pathname.indexOf(RELAY) + RELAY.length);
  if (!/^\/(static|array|e|i|s|flags|decide)\//.test(path))
    return new Response(null, { status: 404 });
  const host = /^\/(static|array)\//.test(path) ? FILES : EVENTS;
  try {
    const answer = await fetch(host + path + search, {
      method: request.method,
      headers: pick(request.headers, ASKED),
      body: request.method === "POST" ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return new Response(answer.body, {
      status: answer.status,
      headers: pick(answer.headers, ANSWERED),
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
