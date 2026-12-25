"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import {
  allowAnalytics,
  holdAnalytics,
  refuseAnalytics,
  trackPage,
} from "@ticketwaze/product-analytics";
import { useConsent } from "./ConsentProvider";

/**
 * PostHog, only once the visitor has accepted analytics cookies: the pages
 * seen. Renders nothing.
 */
export default function ProductAnalytics() {
  const { consent } = useConsent();
  const pathname = usePathname();

  const granted = consent === "granted";

  useEffect(() => {
    if (granted) allowAnalytics("website");
    else if (consent === "denied") refuseAnalytics();
    else holdAnalytics();
  }, [consent, granted]);

  useEffect(() => {
    if (granted) trackPage();
  }, [granted, pathname]);

  return null;
}
