/**
 * The period the Partners page is filtered to. It lives in the URL, like the
 * Analytics filter: `?period=7d|month|30d|year|all`, or `?from=&to=` (yyyy-MM-dd)
 * for a range of the admin's own, shown as "custom". This month by default.
 */
export const PARTNER_PERIODS = ["7d", "month", "30d", "year", "all", "custom"] as const;
export type PartnerPeriod = (typeof PARTNER_PERIODS)[number];
export const DEFAULT_PARTNER_PERIOD: PartnerPeriod = "month";

export type PartnerRange = {
  period: PartnerPeriod;
  /** yyyy-MM-dd; only set for a custom range. */
  from: string | null;
  to: string | null;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (value: unknown) => (typeof value === "string" && DAY.test(value) ? value : null);

export function readPartnerRange(query: {
  period?: string;
  from?: string;
  to?: string;
}): PartnerRange {
  const from = day(query.from);
  const to = day(query.to);
  if (from || to || query.period === "custom") {
    return { period: "custom", from, to };
  }
  const period = PARTNER_PERIODS.includes(query.period as PartnerPeriod)
    ? (query.period as PartnerPeriod)
    : DEFAULT_PARTNER_PERIOD;
  return { period, from: null, to: null };
}

/** What the API's partners overview is asked for. */
export function partnerRangeQuery(range: PartnerRange): string {
  const params = new URLSearchParams();
  if (range.period === "custom") {
    if (range.from) params.set("from", range.from);
    if (range.to) params.set("to", range.to);
    // A custom range with no dates yet is not "all time": fall back to the default.
    if (!range.from && !range.to) params.set("period", DEFAULT_PARTNER_PERIOD);
  } else {
    params.set("period", range.period);
  }
  return params.toString();
}
