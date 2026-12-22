"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RouteError({ reset }: RouteErrorProps) {
  return (
    <main className="grid min-h-[65dvh] flex-1 place-items-center px-4 py-16 sm:px-6 lg:px-8">
      <section
        role="alert"
        aria-labelledby="route-error-heading"
        className="w-full max-w-xl rounded-2xl border border-border bg-card p-7 text-center shadow-sm sm:p-10"
      >
        <p className="text-sm font-semibold tracking-[0.14em] text-primary uppercase">
          500 · Internal server error
        </p>
        <h1
          id="route-error-heading"
          className="mt-4 font-heading text-3xl font-semibold tracking-tight text-card-foreground sm:text-4xl"
        >
          Something unexpected happened.
        </h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          Please try again. If the problem continues, return to the home page
          and try again later.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Button type="button" onClick={reset}>
            Try again
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Return Home</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
