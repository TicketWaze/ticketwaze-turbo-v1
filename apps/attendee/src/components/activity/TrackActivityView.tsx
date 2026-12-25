"use client";

import { useEffect } from "react";
import { track } from "@ticketwaze/product-analytics";
import { trackEngagement } from "@/lib/engagement";
import type { aboutActivity } from "@/lib/aboutActivity";

/** Matches the API's dedupe window; saves a request on reloads in between. */
const WINDOW_MS = 30 * 60 * 1000;

/**
 * Counts one view of an activity page for the organiser's analytics. Renders
 * nothing. The API dedupes too; this only spares the request on a reload or a
 * back-navigation within the same window.
 */
export default function TrackActivityView({
  activityId,
  about,
}: {
  activityId: string;
  /** For our own product analytics. Without it, only the organiser's count. */
  about?: ReturnType<typeof aboutActivity>;
}) {
  useEffect(() => {
    if (about) track("activity_viewed", about);
    // Once for each activity: `about` is a new object at every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityId]);

  useEffect(() => {
    const key = `tw:view:${activityId}`;
    try {
      const last = Number(window.sessionStorage.getItem(key) ?? 0);
      if (Date.now() - last < WINDOW_MS) return;
      window.sessionStorage.setItem(key, String(Date.now()));
    } catch {
      // Storage blocked: report anyway, the API dedupes.
    }
    trackEngagement(activityId, "view");
  }, [activityId]);
  return null;
}
