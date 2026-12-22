import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Sign In Required",
  description: "Sign in to continue to the requested NUVYRA page.",
};

export default function UnauthorizedPage() {
  return (
    <main className="grid min-h-[65dvh] flex-1 place-items-center px-4 py-16 sm:px-6 lg:px-8">
      <section
        aria-labelledby="unauthorized-heading"
        className="w-full max-w-xl rounded-2xl border border-border bg-card p-7 text-center shadow-sm sm:p-10"
      >
        <p className="text-sm font-semibold tracking-[0.14em] text-primary uppercase">
          401 · Sign in required
        </p>
        <h1
          id="unauthorized-heading"
          className="mt-4 font-heading text-3xl font-semibold tracking-tight text-card-foreground sm:text-4xl"
        >
          Sign in to continue.
        </h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          You need to be signed in to access this page. Sign in with your
          NUVYRA account, or return to the public website.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild>
            <Link href="/login">Go to Login</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Return Home</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
