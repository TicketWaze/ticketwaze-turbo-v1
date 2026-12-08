import SignedOutState from "@/components/SignedOutState";
import AttendeeLayout from "@/components/Layouts/AttendeeLayout";
import { auth } from "@/lib/auth";
import UpcomingPageContent from "./UpcomingPageContent";
import { getTranslations } from "next-intl/server";
import { Event, MySeasonPasses } from "@ticketwaze/typescript-config";

export default async function UpcomingPage() {
  const session = await auth();

  if (!session) {
    const title = (await getTranslations("Upcoming"))("title");
    return (
      <AttendeeLayout title={title}>
        <SignedOutState page="upcoming" title={title} />
      </AttendeeLayout>
    );
  }

  // This is an authenticated, per-user request, so never cache it. Guard every
  // failure path: the API returns `{ status: 'failed' }` (no `events`) on error
  // and middleware can return a 401, both of which previously left `events`
  // undefined and crashed the client component on `events.filter`.
  let events: Event[] = [];
  // Season passes are tickets under a season, so they come separately too.
  let seasons: MySeasonPasses[] = [];

  const headers = {
    Authorization: `Bearer ${session?.user.accessToken}`,
    "Content-Type": "application/json",
  };

  const [eventResult, seasonResult] = await Promise.allSettled([
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/events/upcoming`, {
      method: "GET",
      headers,
      cache: "no-store",
    }),
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/season-passes/mine`, {
      method: "GET",
      headers,
      cache: "no-store",
    }),
  ]);

  if (seasonResult.status === "fulfilled") {
    try {
      const seasonResponse = await seasonResult.value.json();
      if (seasonResult.value.ok && Array.isArray(seasonResponse?.seasons)) {
        seasons = seasonResponse.seasons;
      } else {
        console.error("Failed to load season passes:", seasonResponse);
      }
    } catch (error) {
      console.error("Error parsing season passes:", error);
    }
  } else {
    console.error("Error fetching season passes:", seasonResult.reason);
  }

  if (eventResult.status === "fulfilled") {
    try {
      const eventResponse = await eventResult.value.json();
      if (eventResult.value.ok && Array.isArray(eventResponse?.events)) {
        events = eventResponse.events;
      } else {
        console.error("Failed to load upcoming events:", eventResponse);
      }
    } catch (error) {
      console.error("Error parsing upcoming events:", error);
    }
  } else {
    console.error("Error fetching upcoming events:", eventResult.reason);
  }

  return (
    <AttendeeLayout title="Upcoming" className="overflow-x-hidden">
      <UpcomingPageContent events={events} seasons={seasons} />
    </AttendeeLayout>
  );
}
