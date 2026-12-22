import { AdminRequestDetails } from "@/components/admin/admin-request-details";

export default async function AdminRequestPage({ params }: PageProps<"/admin/requests/[id]">) {
  const { id } = await params;
  return <AdminRequestDetails requestId={id} />;
}
