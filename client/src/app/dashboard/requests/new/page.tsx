import type { Metadata } from "next";
import { RequestPickupForm } from "@/components/dashboard/request-pickup-form";

export const metadata: Metadata = {
  title: "Request Pickup",
  description:
    "Send a new waste collection pickup request to NUVYRA.",
};

// The dashboard topbar already renders the page <h1> ("Request Pickup")
// from its pathname title map, so this page only adds a short intro and
// the form itself.
export default function RequestPickupPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <p className="mb-2 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
        New pickup request
      </p>
      <p className="mb-6 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
        Choose the waste categories, add the estimated weights, and tell us
        where and when the collection should happen.
      </p>
      <RequestPickupForm />
    </div>
  );
}
