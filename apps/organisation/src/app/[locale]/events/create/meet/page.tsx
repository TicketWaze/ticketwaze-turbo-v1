import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import UnauthorizedView from "@/components/Layouts/UnauthorizedView";
import { OrganisationPolicy } from "@/lib/role/organisationPolicy";
import { auth } from "@/lib/auth";
import { getLocale } from "next-intl/server";
import OnlineProviderPicker, { GoogleStatus } from "./OnlineProviderPicker";

/**
 * THE GOOGLE MEET STEP OF AN ONLINE EVENT.
 *
 * A step in the existing flow rather than a separate create tree: connect
 * Google and declare the plan, then carry on through the same category list and
 * the same three-step form.
 *
 * The connection is read here rather than in the browser so the card can
 * already say what it is — connect, or go — instead of flashing a generic
 * button and correcting itself.
 */
export default async function OnlinePlatformPage({
  searchParams,
}: {
  searchParams: Promise<{ code: string | undefined }>;
}) {
  const { code } = await searchParams;
  const session = await auth();
  const locale = await getLocale();

  const authorized = OrganisationPolicy.fromSession(
    session?.activeOrganisation?.myPermissions ?? [],
  ).createEvent();
  if (!authorized) {
    return <UnauthorizedView />;
  }

  const organisationId = session?.activeOrganisation?.organisationId;

  /**
   * Google's connection state has to come from the API now: the refresh token
   * used to be serialized onto the organisation and read in the browser, which
   * was a credential leak and is no longer sent.
   */
  const googlePending = (async (): Promise<GoogleStatus> => {
    try {
      const request = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/events/google/${organisationId}/status`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.user.accessToken}`,
            "Accept-Language": locale,
            origin: process.env.NEXT_PUBLIC_ORGANISATION_URL!,
          },
          cache: "no-store",
        },
      );
      const response = await request.json();
      if (response.status === "success" && response.google) {
        return response.google;
      }
    } catch (error) {
      console.error("Failed to read the Google connection status:", error);
    }
    return { connected: false, available: false };
  })();

  const googleStatus = await googlePending;

  return (
    <OrganizerLayout title="OnlinePlatformPage">
      <OnlineProviderPicker code={code} google={googleStatus} />
    </OrganizerLayout>
  );
}
