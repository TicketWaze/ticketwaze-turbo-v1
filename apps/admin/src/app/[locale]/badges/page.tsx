import AdminLayout from "@/components/Layouts/AdminLayout";
import { auth } from "@/lib/auth";
import BadgesPageContent, { type BadgesData } from "./BadgesPageContent";

export default async function BadgesPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; status?: string; search?: string; page?: string }>;
}) {
  const session = await auth();
  const filters = await searchParams;

  const params = new URLSearchParams();
  for (const key of ["role", "status", "search", "page"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }

  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/admin/badges?${params}`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${session?.user.accessToken}` },
  }).catch(() => null);
  const data = (await response?.json().catch(() => null)) as
    | (BadgesData & { status: string })
    | null;

  return (
    <AdminLayout>
      <BadgesPageContent
        data={data?.status === "success" ? data : null}
        filters={{
          role: filters.role ?? null,
          status: filters.status ?? null,
          search: filters.search ?? "",
        }}
      />
    </AdminLayout>
  );
}
