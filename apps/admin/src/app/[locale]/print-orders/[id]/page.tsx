import AdminLayout from "@/components/Layouts/AdminLayout";
import { auth } from "@/lib/auth";
import PrintOrderDetail, { type PrintOrderFull } from "./PrintOrderDetail";

export default async function PrintOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  const { id } = await params;
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/admin/print-orders/${encodeURIComponent(id)}`,
    {
      cache: "no-store",
      headers: { Authorization: `Bearer ${session?.user.accessToken}` },
    },
  ).catch(() => null);
  const json = await res?.json().catch(() => null);
  return (
    <AdminLayout>
      <PrintOrderDetail order={json?.status === "success" ? (json.order as PrintOrderFull) : null} />
    </AdminLayout>
  );
}
