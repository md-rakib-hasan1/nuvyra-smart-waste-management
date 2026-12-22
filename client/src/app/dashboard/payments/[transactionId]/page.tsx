import type { Metadata } from "next";
import { CustomerPaymentDetails } from "@/components/dashboard/customer-payment-details";

export const metadata: Metadata = {
  title: "Payment Details",
  description: "View details for your NUVYRA payment transaction.",
};

export default async function CustomerPaymentDetailsPage({
  params,
}: {
  params: Promise<{ transactionId: string }>;
}) {
  const { transactionId } = await params;
  return <CustomerPaymentDetails transactionId={transactionId} />;
}
