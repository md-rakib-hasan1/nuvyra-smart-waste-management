import { AdminOperatorDetails } from "@/components/admin/admin-operator-details";

export default async function AdminOperatorPage({ params }: PageProps<"/admin/operators/[id]">) {
  const { id } = await params;
  return <AdminOperatorDetails operatorId={id} />;
}
