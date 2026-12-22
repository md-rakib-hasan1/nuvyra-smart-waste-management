import type { Metadata } from "next";
import { CustomerDashboardOverview } from "@/components/dashboard/customer-dashboard-overview";

export const metadata: Metadata = {
  title: "Customer Dashboard",
  description: "View your collection requests and account activity.",
};

export default function CustomerDashboardPage() {
  return <CustomerDashboardOverview />;
}
