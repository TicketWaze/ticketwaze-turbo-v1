/**
 * What an activity can be filed under, in the groups the forms show.
 *
 * The keys are the API's (`app/services/event_categories.ts`) and the mobile
 * app's (`src/lib/categories.ts`): change the three together. The names are in
 * the messages, here and in the attendee app (`Explore.categories`).
 */
export const CATEGORY_GROUPS = {
  music: [
    "concert",
    "konpa",
    "rap",
    "rara",
    "twoubadou",
    "racine",
    "gospel",
    "jazz",
    "reggae",
    "afrobeats",
    "electro",
    "classical",
  ],
  party: ["festival", "carnival", "party", "beach_party", "country_fair"],
  stage: ["comedy", "theater", "dance", "cinema", "poetry", "fashion"],
  sport: [
    "sport",
    "football",
    "basketball",
    "volleyball",
    "running",
    "cycling",
    "martial_arts",
    "fitness",
  ],
  food: ["food_festival", "tasting", "street_food", "cooking_class"],
  art: ["art", "crafts", "books", "cultural", "photography"],
  learn: [
    "conference",
    "seminar",
    "workshop",
    "training",
    "languages",
    "education",
    "health",
  ],
  work: ["business", "startup", "tech", "networking", "jobs", "agriculture"],
  family: ["kids", "family", "meetup", "games", "video_games"],
  community: ["religious", "charity", "fundraiser", "diaspora", "community"],
  outdoors: ["trip", "hiking", "beach"],
} as const;

export type CategoryGroup = keyof typeof CATEGORY_GROUPS;
export type EventCategory = (typeof CATEGORY_GROUPS)[CategoryGroup][number];

export const GROUPS = Object.keys(CATEGORY_GROUPS) as CategoryGroup[];

/** Categories an event can be filed under, as stored by the API. */
export const EVENT_CATEGORIES: readonly EventCategory[] = GROUPS.flatMap(
  (group) => [...CATEGORY_GROUPS[group]],
);

/** Nobody runs or tastes through a screen. */
const IN_PERSON: readonly EventCategory[] = [
  "festival",
  "carnival",
  "beach_party",
  "country_fair",
  "sport",
  "football",
  "basketball",
  "volleyball",
  "running",
  "cycling",
  "martial_arts",
  "food_festival",
  "tasting",
  "street_food",
  "family",
  "trip",
  "hiking",
  "beach",
];
export const ONLINE_EVENT_CATEGORIES = EVENT_CATEGORIES.filter(
  (category) => !IN_PERSON.includes(category),
);
