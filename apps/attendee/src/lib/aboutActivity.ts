/** What product analytics says of an activity: nothing about a person. */
export const aboutActivity = (event: {
  eventId: string;
  organisationId?: string;
  eventType?: string;
  city?: string | null;
  eventCategory?: string;
}) => ({
  activity_id: event.eventId,
  organisation_id: event.organisationId,
  category: event.eventType,
  city: event.city ?? null,
  online: event.eventCategory === "meet",
});
