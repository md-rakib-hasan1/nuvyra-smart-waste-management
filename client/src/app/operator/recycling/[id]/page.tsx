import type { Metadata } from "next";
import { OperatorRecyclingDetails } from "@/components/operator/operator-recycling-details";

export const metadata: Metadata = {
  title: "Recycling Details",
  description: "Record and process recycling weights for an assigned request.",
};

export default async function OperatorRecyclingDetailsPage({
  params,
}: PageProps<"/operator/recycling/[id]">) {
  const { id } = await params;
  return <OperatorRecyclingDetails requestId={id} />;
}
