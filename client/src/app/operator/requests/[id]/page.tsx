import type { Metadata } from "next";
import { OperatorRequestDetails } from "@/components/operator/operator-request-details";

export const metadata: Metadata = {
  title: "Request Details",
  description: "Review an assigned collection request and record its collection.",
};

export default async function OperatorRequestDetailsPage({
  params,
}: PageProps<"/operator/requests/[id]">) {
  const { id } = await params;
  return <OperatorRequestDetails requestId={id} />;
}
