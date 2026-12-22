import type { Metadata } from "next";
import { OperatorAssignedRequests } from "@/components/operator/operator-assigned-requests";

export const metadata: Metadata = {
  title: "Assigned Requests",
  description: "Review collection requests assigned to you.",
};

export default function OperatorAssignedRequestsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <p className="mb-2 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
        Your collection queue
      </p>
      <p className="mb-6 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
        Search and organize collection requests assigned to you.
      </p>
      <OperatorAssignedRequests />
    </div>
  );
}
