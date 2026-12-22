import type { Metadata } from "next";
import { OperatorRecyclingRequests } from "@/components/operator/operator-recycling-requests";

export const metadata: Metadata = {
  title: "Waste Sorting & Recycling",
  description: "Review paid collection requests and record waste sorting.",
};

export default function OperatorRecyclingPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <p className="mb-2 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
        Waste processing queue
      </p>
      <p className="mb-6 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
        Paid collection requests ready for category-by-category recycling work.
      </p>
      <OperatorRecyclingRequests />
    </div>
  );
}
