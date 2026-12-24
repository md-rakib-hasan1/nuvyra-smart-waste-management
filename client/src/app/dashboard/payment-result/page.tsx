import type { Metadata } from "next";
import { CustomerPaymentResult } from "@/components/dashboard/customer-payment-result";
export const metadata: Metadata = {
  title: "Payment Result",
  description: "Check the status of your NUVYRA collection payment.",
};
export default async function PaymentResultPage({
  searchParams,
}: {
  searchParams: Promise<{
    request_id?: string | string[];
    cancelled?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const requestId = Array.isArray(params.request_id)
    ? params.request_id[0]
    : params.request_id;
  const cancelled = Array.isArray(params.cancelled)
    ? params.cancelled[0] === "true"
    : params.cancelled === "true";
  return (
    <CustomerPaymentResult
      requestId={requestId ?? null}
      cancelled={cancelled}
    />
  );
}
