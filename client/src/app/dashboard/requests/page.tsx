import type { Metadata } from "next";
import { MyRequestsList } from "@/components/dashboard/my-requests-list";

export const metadata: Metadata = {
  title: "My Requests",
  description: "View and track your NUVYRA waste collection requests.",
};

// The dashboard topbar already renders the page <h1> ("My Requests") from
// its pathname title map, so this page only adds a short intro and the
// request list itself.
export default function MyRequestsPage() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <p className="mb-2 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
        Your pickup requests
      </p>
      <p className="mb-6 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
        Search, filter, and sort your collection requests, then follow each
        one from pickup to completion.
      </p>
      <MyRequestsList />
    </div>
  );
}
