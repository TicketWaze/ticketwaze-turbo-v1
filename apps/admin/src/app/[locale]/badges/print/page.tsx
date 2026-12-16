import { auth } from "@/lib/auth";
import BadgePrintContent from "./BadgePrintContent";
import type { Badge } from "../BadgeCard";

/**
 * Print sheet: `?ids=a,b,c` lays the badges out on A4 (3 × 3 per page), ready
 * for the browser's print dialog. No admin chrome, so nothing else is printed.
 */
export default async function BadgePrintPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const session = await auth();
  const { ids } = await searchParams;
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/admin/badges/by-ids?ids=${encodeURIComponent(ids ?? "")}`,
    { cache: "no-store", headers: { Authorization: `Bearer ${session?.user.accessToken}` } },
  ).catch(() => null);
  const body = (await response?.json().catch(() => null)) as
    | { status: string; badges: Badge[] }
    | null;

  return <BadgePrintContent badges={body?.status === "success" ? body.badges : []} />;
}
