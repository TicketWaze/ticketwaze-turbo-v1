import { getLocale } from "next-intl/server";
import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import UnauthorizedView from "@/components/Layouts/UnauthorizedView";
import FetchFailedErrorView from "@/components/shared/FetchFailedErrorView";
import { auth } from "@/lib/auth";
import { OrganisationPolicy } from "@/lib/role/organisationPolicy";
import type { PayHook, PayPaymentsPage } from "@/lib/pay";
import HookDetail from "../HookDetail";

/** One hook's page: its details, its figures and its payments. */
export default async function HookPage({
  params,
}: {
  params: Promise<{ hookId: string }>;
}) {
  const { hookId } = await params;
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

  let hookRequest: Response;
  let paymentsRequest: Response;
  try {
    [hookRequest, paymentsRequest] = await Promise.all([
      get(`/pay/hooks/${encodeURIComponent(hookId)}`),
      get(`/pay/payments?limit=10&hookId=${encodeURIComponent(hookId)}`),
    ]);
  } catch {
    return (
      <OrganizerLayout title="">
        <FetchFailedErrorView />
      </OrganizerLayout>
    );
  }
  if (hookRequest.status === 403 || paymentsRequest.status === 403) {
    return <UnauthorizedView />;
  }
  const hook = (await hookRequest.json().catch(() => null))?.hook as
    | PayHook
    | undefined;
  const payments = (await paymentsRequest
    .json()
    .catch(() => null)) as PayPaymentsPage | null;
  if (!hookRequest.ok || !hook || !paymentsRequest.ok || !payments?.payments) {
    return (
      <OrganizerLayout title="">
        <FetchFailedErrorView />
      </OrganizerLayout>
    );
  }

  return (
    <OrganizerLayout title="">
      <HookDetail
        hook={hook}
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
