import { getLocale } from "next-intl/server";
import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import UnauthorizedView from "@/components/Layouts/UnauthorizedView";
import FetchFailedErrorView from "@/components/shared/FetchFailedErrorView";
import KycGateView from "@/components/kyc/KycGateView";
import { auth } from "@/lib/auth";
import { getKycAccess } from "@/lib/kycServer";
import { OrganisationPolicy } from "@/lib/role/organisationPolicy";
import type { PayOverview, PayPaymentsPage } from "@/lib/pay";
import PayHome from "./PayHome";

/**
 * SETTINGS › TICKETWAZE PAY: the organisation's hooks (one per website or app)
 * and what they collected. Money lands in the same balance as ticket income and
 * is withdrawn from Finance, which also lists the payments.
 *
 * Seeing hooks and payments is `finance.view` or `api_keys.manage`; creating and
 * editing them is `api_keys.manage`, the webhook `webhooks.manage`.
 */
export default async function PayPage() {
  const locale = await getLocale();
  const session = await auth();
  const organisationId = session?.activeOrganisation?.organisationId;
  const policy = OrganisationPolicy.fromSession(
    session?.activeOrganisation?.myPermissions ?? [],
  );
  const canManage = policy.manageApiKeys();
  if (!canManage && !policy.viewFinance()) return <UnauthorizedView />;

  const get = (path: string) =>
    fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/organisations/${organisationId}${path}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": locale,
          "origin": process.env.NEXT_PUBLIC_ORGANISATION_URL!,
          "Authorization": `Bearer ${session?.user.accessToken}`,
        },
        cache: "no-store",
      },
    );

  // Both reads start together; neither waits for the other.
  let overviewRequest: Response;
  let paymentsRequest: Response;
  try {
    [overviewRequest, paymentsRequest] = await Promise.all([
      get("/pay"),
      get("/pay/payments?limit=10"),
    ]);
  } catch {
    return (
      <OrganizerLayout title="">
        <FetchFailedErrorView />
      </OrganizerLayout>
    );
  }
  if (overviewRequest.status === 403 || paymentsRequest.status === 403) {
    return <UnauthorizedView />;
  }
  const overview = (await overviewRequest
    .json()
    .catch(() => null)) as PayOverview | null;
  const payments = (await paymentsRequest
    .json()
    .catch(() => null)) as PayPaymentsPage | null;
  if (
    !overviewRequest.ok ||
    !paymentsRequest.ok ||
    !overview?.hooks ||
    !payments?.payments
  ) {
    return (
      <OrganizerLayout title="">
        <FetchFailedErrorView />
      </OrganizerLayout>
    );
  }

  // Not verified and no hook yet: say why and where to go, as for withdrawals.
  // With hooks already, the page stays readable even if verification is later
  // withdrawn (the API then refuses new payments by itself).
  if (overview.hooks.length === 0) {
    const kyc = await getKycAccess();
    if (kyc && kyc.status !== "approved") {
      return (
        <OrganizerLayout title="">
          <KycGateView
            action="pay"
            status={kyc.status}
            canVerify={kyc.canVerify}
          />
        </OrganizerLayout>
      );
    }
  }

  return (
    <OrganizerLayout title="">
      <PayHome
        overview={overview}
        initial={payments}
        canManage={canManage}
        canWebhooks={policy.manageWebhooks()}
        currency={
          session?.activeOrganisation?.currency === "USD" ? "USD" : "HTG"
        }
      />
    </OrganizerLayout>
  );
}
