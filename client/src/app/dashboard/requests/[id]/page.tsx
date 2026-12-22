import type { Metadata } from "next";
import { CustomerRequestDetails } from "@/components/dashboard/customer-request-details";

export const metadata: Metadata = {
  title: "Request Details",
  description: "View your NUVYRA collection request details.",
};

export default async function CustomerRequestDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CustomerRequestDetails requestId={id} />;
}
