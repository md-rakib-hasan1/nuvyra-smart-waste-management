import { AdminAreaDetails } from "@/components/admin/admin-area-details";

export default async function AdminAreaPage({
  params,
}: PageProps<"/admin/areas/[id]">) {
  const { id } = await params;
  return <AdminAreaDetails areaId={id} />;
}
