import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Access Denied",
  description: "Your account does not have permission to view this page.",
};

export default function AccessDeniedPage() {
  return (
    <main className="grid min-h-[65dvh] flex-1 place-items-center px-4 py-16 sm:px-6 lg:px-8">
      <section
        aria-labelledby="access-denied-heading"
        className="w-full max-w-xl rounded-2xl border border-border bg-card p-7 text-center shadow-sm sm:p-10"
      >
        <p className="text-sm font-semibold tracking-[0.14em] text-primary uppercase">
          403 · Access denied
        </p>
        <h1
          id="access-denied-heading"
          className="mt-4 font-heading text-3xl font-semibold tracking-tight text-card-foreground sm:text-4xl"
        >
          You don&apos;t have permission to view this page.
        </h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          This page is not available to your account. Return to the public
          website and choose a page you can access.
        </p>
        <div className="mt-7 flex justify-center">
          <Button asChild>
            <Link href="/">Return Home</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
