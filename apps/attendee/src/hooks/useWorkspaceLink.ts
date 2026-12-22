"use client";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useLocale } from "next-intl";

/**
 * Remembered per user, so the sidebar, which remounts on every page, does not
 * blink while it asks again.
 */
const known = new Map<string, boolean>();

/**
 * The navigation's way into the organisation dashboard: "My workspace" for
 * someone who belongs to an organisation, "Sell tickets" for everyone else.
 *
 * Null while we cannot tell, so the wrong label is never shown.
 */
export function useWorkspaceLink(): {
  labelKey: "links.workspace" | "links.sellTickets";
  href: string;
} | null {
  const locale = useLocale();
  const { data: session, status } = useSession();
  const userId = session?.user?.userId;
  const accessToken = session?.user?.accessToken;
  const [answer, setAnswer] = useState<{ userId: string; has: boolean }>();

  useEffect(() => {
    if (!userId || !accessToken) return;
    let cancelled = false;
    // Asked again each mount: the remembered answer only fills the gap.
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/organisations/self`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    })
      .then((response) => response.json())
      .then((body) => {
        if (body?.status !== "success") return;
        const has = (body.organisations?.length ?? 0) > 0;
        known.set(userId, has);
        if (!cancelled) setAnswer({ userId, has });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, accessToken]);

  // The dashboard is its own app, with its own sign-in.
  const dashboard = `${process.env.NEXT_PUBLIC_ORGANISATION_URL}/${locale}`;

  if (status === "unauthenticated") {
    return {
      labelKey: "links.sellTickets",
      href: `${dashboard}/auth/register?role=organizer`,
    };
  }
  if (!userId) return null;

  const has = answer?.userId === userId ? answer.has : known.get(userId);
  if (has === undefined) return null;
  return has
    ? { labelKey: "links.workspace", href: dashboard }
    : { labelKey: "links.sellTickets", href: `${dashboard}/auth/onboarding` };
}
