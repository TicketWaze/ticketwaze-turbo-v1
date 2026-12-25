"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  allowAnalytics,
  holdAnalytics,
  refuseAnalytics,
  trackPage,
  trackPerson,
} from "@ticketwaze/product-analytics";
import { useConsent } from "./ConsentProvider";

/**
 * PostHog, only once the visitor has accepted analytics cookies: the pages
 * seen, and whose they are once signed in. Renders nothing.
 */
export default function ProductAnalytics() {
  const { consent } = useConsent();
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const userId = session?.user?.userId ?? null;
  const granted = consent === "granted";

  useEffect(() => {
    if (granted) allowAnalytics("organisation");
    else if (consent === "denied") refuseAnalytics();
    else holdAnalytics();
  }, [consent, granted]);

  useEffect(() => {
    if (granted && status !== "loading") trackPerson(userId);
  }, [granted, status, userId]);

  useEffect(() => {
    if (granted) trackPage();
  }, [granted, pathname]);

  return null;
}
