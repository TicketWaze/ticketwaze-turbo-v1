import AdminLayout from "@/components/Layouts/AdminLayout";
import { auth } from "@/lib/auth";
import PrintOrdersPageContent, { type PrintOrdersData } from "./PrintOrdersPageContent";

export default async function PrintOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; search?: string; page?: string }>;
}) {
  const session = await auth();
  const filters = await searchParams;

  const params = new URLSearchParams();
  for (const key of ["status", "search", "page"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }

  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/admin/print-orders?${params}`,
    {
      cache: "no-store",
      headers: { Authorization: `Bearer ${session?.user.accessToken}` },
    },
  ).catch(() => null);
  const data = (await response?.json().catch(() => null)) as
    | (PrintOrdersData & { status: string })
    | null;

  return (
    <AdminLayout>
      <PrintOrdersPageContent
        data={data?.status === "success" ? data : null}
        filters={{ status: filters.status ?? null, search: filters.search ?? "" }}
      />
    </AdminLayout>
  );
}
