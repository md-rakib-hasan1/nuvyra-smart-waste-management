import type { Metadata } from "next";
import { OperatorDashboardOverview } from "@/components/operator/operator-dashboard-overview";

export const metadata: Metadata = {
  title: "Operator Dashboard",
  description: "View assigned collection activity and recorded waste statistics.",
};

export default function OperatorDashboardPage() {
  return <OperatorDashboardOverview />;
}
