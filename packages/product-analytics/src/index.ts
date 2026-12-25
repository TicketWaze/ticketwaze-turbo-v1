import type { PostHog } from "posthog-js";
import { RELAY } from "./relay";

/**
 * PRODUCT ANALYTICS (PostHog) for the sites.
 *
 * The library is only downloaded once the visitor has accepted analytics
 * cookies; before that, and without a token, nothing is loaded, stored or sent.
 *
 * What the server knows for sure is told by the API, so it is never counted
 * twice: `signed_up`, `activity_submitted`, `activity_published` and
 * `purchase_completed`. The mobile app uses these names too: change them
 * together.
 *
 * Never in an event: a name, an address, a phone number, a ticket's code, what
 * was typed. A person is their `userId`.
 */
export type Site = "attendee" | "organisation" | "website";

type About = {
  activity_id: string;
  organisation_id?: string;
  category?: string;
  city?: string | null;
  online?: boolean;
};

export type AnalyticsEvents = {
  activity_viewed: About & { past?: boolean };
  activity_shared: { activity_id: string; channel: string };
  checkout_started: About;
  payment_started: About & {
    method: string;
    ticket_count: number;
    guest: boolean;
  };
};

/**
 * PostHog's project token only allows sending events, and is made to be public:
 * every page that sends one shows it. The staging sites have it by default;
 * production sends nothing until NEXT_PUBLIC_POSTHOG_TOKEN is set.
 */
const STAGING_TOKEN = "phc_CRN67EVcwJRpU3r4bJsarmgTcx27bD6ZBQHe6CFWYDsE";
const onStaging =
  typeof window !== "undefined" &&
  /(^|[.-])staging[.-].*ticketwaze\.com$/.test(window.location.hostname);
const TOKEN =
  process.env.NEXT_PUBLIC_POSTHOG_TOKEN ||
  (onStaging ? STAGING_TOKEN : undefined);

/** Whether there is anything to ask the visitor's consent for. */
export const isProductAnalyticsOn = (): boolean => Boolean(TOKEN);

let client: PostHog | null = null;
let loading: Promise<void> | null = null;
// Null until the page has read the visitor's choice.
let allowed: boolean | null = null;
// Told before the library was there: sent once it is, never if it was refused.
let waiting: ((posthog: PostHog) => void)[] = [];

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * An address without what it can give away: no query (reset codes, e-mails),
 * no e-mail or token in the path. Campaign tags are read apart by PostHog.
 */
export function safePath(path: string): string {
  return path
    .split(/[?#]/)[0]!
    .split("/")
    .map((part) => {
      let text = part;
      try {
        text = decodeURIComponent(part);
      } catch {
        // Not an encoded text: looked at as it is.
      }
      if (text.includes("@")) return "[email]";
      if (UUID.test(text)) return "[id]";
      return /^[\w.-]{24,}$/.test(text) && /\d/.test(text) ? "[token]" : part;
    })
    .join("/");
}

function safeUrl(value: unknown): unknown {
  if (typeof value !== "string" || !/^https?:/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.origin + safePath(url.pathname);
  } catch {
    return undefined;
  }
}

/** Every property that holds an address, whatever PostHog calls it. */
function clean(properties: Record<string, unknown> | undefined): void {
  if (!properties) return;
  for (const key of Object.keys(properties)) {
    if (/url|referrer$/i.test(key)) properties[key] = safeUrl(properties[key]);
    else if (/pathname$/i.test(key) && typeof properties[key] === "string")
      properties[key] = safePath(properties[key] as string);
  }
  // A page's title can be somebody's name.
  delete properties.title;
}

/** The visitor accepted: loads the library, once. */
export function allowAnalytics(site: Site): void {
  allowed = true;
  if (!TOKEN || typeof window === "undefined") return;
  if (client) {
    client.opt_in_capturing({ captureEventName: false });
    return;
  }
  loading ??= import("posthog-js")
    .then(({ default: posthog }) => {
      if (!allowed) {
        loading = null;
        return;
      }
      posthog.init(TOKEN, {
        // Through our own address: many browsers that block ads block
        // PostHog's too. Whoever refused is not concerned: nothing is sent.
        api_host: RELAY,
        ui_host: "https://us.posthog.com",
        defaults: "2026-08-30",
        // Pages are told by hand, with a clean address; clicks and keys never.
        capture_pageview: false,
        capture_pageleave: false,
        autocapture: false,
        rageclick: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_performance: false,
        capture_exceptions: false,
        disable_session_recording: true,
        disable_surveys: true,
        advanced_disable_flags: true,
        person_profiles: "identified_only",
        before_send: (event) => {
          if (!event || tooMany()) return null;
          clean(event.properties);
          clean(event.$set);
          clean(event.$set_once);
          event.properties.source = site;
          event.properties.environment = environment();
          return event;
        },
      });
      client = posthog;
      const late = waiting;
      waiting = [];
      for (const tell of late) tell(posthog);
    })
    .catch(() => {
      // Blocked or offline: the site works without it.
      loading = null;
      waiting = [];
    });
}

/** The visitor refused, or changed their mind. */
export function refuseAnalytics(): void {
  allowed = false;
  waiting = [];
  client?.opt_out_capturing();
}

/**
 * No choice yet. It is also what every page reads for an instant while it
 * starts, whatever was chosen: so what was told is kept, in memory only, and
 * leaves if the visitor accepts.
 */
export function holdAnalytics(): void {
  if (client) refuseAnalytics();
  allowed = null;
}

function environment(): "local" | "staging" | "production" {
  const { hostname } = window.location;
  if (hostname === "localhost" || hostname === "127.0.0.1") return "local";
  return hostname === "ticketwaze.com" ||
    (hostname.endsWith(".ticketwaze.com") && !hostname.includes("staging"))
    ? "production"
    : "staging";
}

/** More than anybody clicks in an hour: a page that loops must not use up the month. */
const MOST_AN_HOUR = 600;
let hour = { since: 0, count: 0 };
function tooMany(): boolean {
  const now = Date.now();
  if (now - hour.since > 3_600_000) hour = { since: now, count: 0 };
  hour.count += 1;
  return hour.count > MOST_AN_HOUR;
}

/** Never throws, never waits: nothing may depend on it. */
function tell(act: (posthog: PostHog) => void): void {
  if (allowed === false || !TOKEN) return;
  try {
    if (client && allowed) act(client);
    else if (waiting.length < 50) waiting.push(act);
  } catch {
    // An event lost is better than a page broken.
  }
}

export function track<K extends keyof AnalyticsEvents>(
  event: K,
  properties: AnalyticsEvents[K],
): void {
  const { organisation_id: organisation } = properties as About;
  if (!organisation)
    return tell((posthog) => posthog.capture(event, properties));
  // An organiser looking at their own activity is not the public. Known at
  // once, or within three seconds.
  let told = false;
  const send = () => {
    if (told) return;
    told = true;
    tell((posthog) =>
      posthog.capture(event, {
        ...properties,
        own_team: own?.has(organisation) ?? false,
      }),
    );
  };
  if (own) return send();
  known.push(send);
  setTimeout(send, 3000);
}

/** The organisations of whoever is signed in. Undefined while nobody knows. */
let own: ReadonlySet<string> | undefined;
let known: (() => void)[] = [];
export function setOwnOrganisations(ids: string[] | undefined): void {
  own = ids && new Set(ids);
  if (!own) return;
  const late = known;
  known = [];
  for (const go of late) go();
}

export function trackPage(): void {
  tell((posthog) => posthog.capture("$pageview"));
}

/**
 * Sent with a payment, which ends in a request of the provider's: the API can
 * then tie the purchase to the visit. "none" is an answer too: this visitor
 * refused, and what they buy is counted as anybody's.
 */
export function visitorHeader(): Record<string, string> {
  if (!TOKEN) return {};
  if (allowed === true && client)
    return { "X-Analytics-Id": client.get_distinct_id() };
  return allowed === true ? {} : { "X-Analytics-Id": "none" };
}

/** Whose events the next ones are. Null is a visitor who is not signed in. */
export function trackPerson(userId: string | null): void {
  tell((posthog) => {
    if (userId) posthog.identify(userId);
    // The next person on this browser is somebody else.
    else if (posthog._isIdentified()) posthog.reset();
  });
}
