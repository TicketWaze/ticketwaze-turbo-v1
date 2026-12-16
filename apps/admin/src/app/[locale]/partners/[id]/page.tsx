import AdminLayout from "@/components/Layouts/AdminLayout";
import { auth } from "@/lib/auth";
import PartnerDetail from "./PartnerDetail";
import type { ManagedPartner } from "../PartnerManager";
import type { DefaultFees, PartnersData } from "../partnerShared";

export default async function PartnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; search?: string; page?: string }>;
}) {
  const session = await auth();
  const { id } = await params;
  const filters = await searchParams;
  const api = process.env.NEXT_PUBLIC_API_URL;
  const headers = { Authorization: `Bearer ${session?.user.accessToken}` };
  const canManage = ((session?.user.effectivePermissionKeys ?? []) as string[]).includes(
    "partners.manage",
  );

  const [partnerResponse, feesResponse] = await Promise.all([
    fetch(`${api}/admin/partners/${encodeURIComponent(id)}`, { cache: "no-store", headers }).catch(
      () => null,
    ),
    fetch(`${api}/admin/partners/fees`, { cache: "no-store", headers }).catch(() => null),
  ]);
  const partnerJson = (await partnerResponse?.json().catch(() => null)) as
    | { status: string; partner: ManagedPartner }
    | null;
  const partner = partnerJson?.status === "success" ? partnerJson.partner : null;
  const feesJson = (await feesResponse?.json().catch(() => null)) as
    | ({ status: string } & DefaultFees)
    | null;

  // The payments of this partner only, filtered by the page's own filters.
  let data: PartnersData | null = null;
  if (partner) {
    const params = new URLSearchParams({ limit: "12", partner: partner.slug });
    for (const key of ["status", "search", "page"] as const) {
      const value = filters[key];
      if (value) params.set(key, value);
    }
    const overview = (await fetch(`${api}/admin/partners-overview?${params}`, {
      cache: "no-store",
      headers,
    })
      .then((response) => response.json())
      .catch(() => null)) as (PartnersData & { status: string }) | null;
    data = overview?.status === "success" ? overview : null;
  }

  return (
    <AdminLayout>
      <PartnerDetail
        partner={partner}
        data={data}
        defaultFees={feesJson?.status === "success" ? feesJson : null}
        canManage={canManage}
        filters={{ status: filters.status ?? null, search: filters.search ?? "" }}
      />
    </AdminLayout>
  );
}
