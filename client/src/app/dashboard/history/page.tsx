import type { Metadata } from "next";
import { CustomerCollectionHistory } from "@/components/dashboard/customer-collection-history";

export const metadata: Metadata = {
  title: "Collection History",
  description: "Review your completed NUVYRA collection requests.",
};

export default function CustomerCollectionHistoryPage() {
  return <CustomerCollectionHistory />;
}
