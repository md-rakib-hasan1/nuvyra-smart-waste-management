import type { Metadata } from "next";
import { CustomerPaymentHistory } from "@/components/dashboard/customer-payment-history";

export const metadata: Metadata = {
  title: "Payment History",
  description: "View your NUVYRA payment transactions.",
};

export default function CustomerPaymentHistoryPage() {
  return <CustomerPaymentHistory />;
}
