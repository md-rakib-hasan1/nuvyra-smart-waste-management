import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page Not Found",
  description: "The page you requested could not be found.",
};

export default function NotFound() {
  return (
    <main className="grid min-h-[65dvh] flex-1 place-items-center px-4 py-16 sm:px-6 lg:px-8">
      <section
        aria-labelledby="not-found-heading"
        className="w-full max-w-xl rounded-2xl border border-border bg-card p-7 text-center shadow-sm sm:p-10"
      >
        <p className="text-sm font-semibold tracking-[0.14em] text-primary uppercase">
          404 · Page not found
        </p>
        <h1
          id="not-found-heading"
          className="mt-4 font-heading text-3xl font-semibold tracking-tight text-card-foreground sm:text-4xl"
        >
          We couldn&apos;t find that page.
        </h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          The link may be incorrect, or the page may no longer be available.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild>
            <Link href="/">Return Home</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/login">Go to Login</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
