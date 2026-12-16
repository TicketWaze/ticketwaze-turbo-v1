import countries from "@/lib/Countries";
import type { EventDraft } from "@/actions/EventActions";
import type { MembershipTier } from "@ticketwaze/typescript-config";
import { EVENT_CATEGORIES } from "@/components/create/CreateParts";

/**
 * What the create form starts with when it is opened from an AI draft.
 *
 * The draft is only a starting point the organiser edits, so everything here is
 * conservative: a value the form could not show (a state that is not in its
 * list, a second ticket tier on a plan that has one) is dropped, not forced in.
 */
export type DraftDefaults = {
  eventName: string;
  eventDescription: string;
  address: string;
  state: string;
  city: string;
  country: string;
  /** The event category the model picked; "" leaves the choice to the organiser. */
  category: string;
  activityTags: string[];
  eventDays: {
    dayNumber: number;
    eventDate: string;
    startTime: string;
    endTime: string;
    timezone: string;
  }[];
  eventCurrency: string;
  ticketTypes: {
    ticketTypeName: string;
    ticketTypeDescription: string;
    ticketTypePrice: string;
    ticketTypeQuantity: string;
    isFree: boolean;
    salesStartAt: string;
    salesEndAt: string;
  }[];
  /** The whole-activity "free" switch (free plans only; Pro sets it per tier). */
  isFree: boolean;
};

const norm = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** The list's own spelling of `value`, or "" when the list has no such entry. */
function pick(value: string, options: string[]): string {
  const wanted = norm(value);
  if (!wanted) return "";
  return options.find((option) => norm(option) === wanted) ?? "";
}

export function draftToDefaults(
  draft: EventDraft,
  membershipTier: MembershipTier,
  fallback: { general: string; generalDescription: string; timezone: string },
): DraftDefaults {
  const country = pick(
    draft.country,
    countries.map((c) => c.name),
  );
  const countryEntry = countries.find((c) => c.name === country);
  const state = countryEntry
    ? pick(
        draft.state,
        countryEntry.state.map((s) => s.name),
      )
    : "";
  const stateEntry = countryEntry?.state.find((s) => s.name === state);
  const city = stateEntry ? pick(draft.city, stateEntry.cities) : "";

  const custom = membershipTier.customTicketTypes;
  // A free plan has one "General" tier; the draft's first tier supplies its
  // price and quantity, nothing else.
  const tiers = (custom ? draft.ticketTypes : draft.ticketTypes.slice(0, 1)).map(
    (tier) => ({
      ticketTypeName: custom ? tier.ticketTypeName : fallback.general,
      ticketTypeDescription: custom
        ? tier.ticketTypeDescription
        : fallback.generalDescription,
      ticketTypePrice: tier.ticketTypePrice,
      ticketTypeQuantity: tier.ticketTypeQuantity,
      isFree: tier.isFree,
      salesStartAt: "",
      salesEndAt: "",
    }),
  );

  return {
    eventName: draft.eventName,
    eventDescription: draft.eventDescription,
    address: draft.address,
    // Haiti unless the draft clearly names another listed country.
    country: country || "Haiti",
    state,
    city,
    category: (EVENT_CATEGORIES as readonly string[]).includes(draft.category)
      ? draft.category
      : "",
    activityTags: draft.activityTags,
    eventDays: (draft.eventDays.length > 0
      ? draft.eventDays
      : [{ dayNumber: 1, eventDate: "", startTime: "", endTime: "" }]
    ).map((day, index) => ({
      ...day,
      dayNumber: index + 1,
      timezone: fallback.timezone,
    })),
    eventCurrency: draft.eventCurrency ?? "HTG",
    ticketTypes: tiers,
    isFree: !custom && tiers.length > 0 && tiers[0]!.isFree,
  };
}
