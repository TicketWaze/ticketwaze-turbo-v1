/** What product analytics says of an activity: nothing about a person. */
export const aboutActivity = (event: {
  eventId: string;
  eventType?: string;
  city?: string | null;
  eventCategory?: string;
}) => ({
  activity_id: event.eventId,
  category: event.eventType,
  city: event.city ?? null,
  online: event.eventCategory === "meet",
});
