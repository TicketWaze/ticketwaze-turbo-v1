"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  allowAnalytics,
  holdAnalytics,
  refuseAnalytics,
  setOwnOrganisations,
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
    if (granted) allowAnalytics("attendee");
    else if (consent === "denied") refuseAnalytics();
    else holdAnalytics();
  }, [consent, granted]);

  useEffect(() => {
    if (granted && status !== "loading") trackPerson(userId);
  }, [granted, status, userId]);

  // Which activities are their own: looking at those is not a visit.
  const accessToken = session?.user?.accessToken;
  useEffect(() => {
    if (!granted || status === "loading") return;
    if (!accessToken) return setOwnOrganisations([]);
    const controller = new AbortController();
    setOwnOrganisations(undefined);
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/organisations/self`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then((body: { organisations?: { organisationId: string }[] }) =>
        setOwnOrganisations(
          (body.organisations ?? []).map((item) => item.organisationId),
        ),
      )
      .catch(() => {});
    return () => controller.abort();
  }, [granted, status, accessToken]);

  useEffect(() => {
    if (granted) trackPage();
  }, [granted, pathname]);

  return null;
}
