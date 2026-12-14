import AdminLayout from "@/components/Layouts/AdminLayout";
import { auth } from "@/lib/auth";
import PartnersPageContent from "./PartnersPageContent";
import type { DefaultFees, PartnersData } from "./partnerShared";

export default async function PartnersPage() {
  const session = await auth();
  const headers = { Authorization: `Bearer ${session?.user.accessToken}` };
  const canManage = ((session?.user.effectivePermissionKeys ?? []) as string[]).includes(
    "partners.manage",
  );

  // The list needs only the per-partner totals; payments are read on a partner's page.
  const [overviewResponse, feesResponse] = await Promise.all([
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/admin/partners-overview?limit=1`, {
      cache: "no-store",
      headers,
    }).catch(() => null),
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/admin/partners/fees`, {
      cache: "no-store",
      headers,
    }).catch(() => null),
  ]);
  const overview = (await overviewResponse?.json().catch(() => null)) as
    | (PartnersData & { status: string })
    | null;
  const fees = (await feesResponse?.json().catch(() => null)) as
    | ({ status: string } & DefaultFees)
    | null;

  return (
    <AdminLayout>
      <PartnersPageContent
        data={overview?.status === "success" ? overview : null}
        defaultFees={fees?.status === "success" ? fees : null}
        canManage={canManage}
      />
    </AdminLayout>
  );
}
