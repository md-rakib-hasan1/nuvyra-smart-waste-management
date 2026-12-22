import { AdminCategoryDetails } from "@/components/admin/admin-category-details";

export default async function AdminCategoryPage({
  params,
}: PageProps<"/admin/categories/[id]">) {
  const { id } = await params;
  return <AdminCategoryDetails categoryId={id} />;
}
