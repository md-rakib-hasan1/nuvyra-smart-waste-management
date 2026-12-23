"use client";

import { Geist } from "next/font/google";
import Link from "next/link";
import { THEME_INIT_SCRIPT } from "@/components/theme/theme-provider";
import { Button } from "@/components/ui/button";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ reset }: GlobalErrorProps) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} h-full antialiased`}>
      <head>
        <title>Internal Server Error | NUVYRA</title>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <main className="grid min-h-dvh flex-1 place-items-center px-4 py-16 sm:px-6 lg:px-8">
          <section
            role="alert"
            aria-labelledby="global-error-heading"
            className="w-full max-w-xl rounded-2xl border border-border bg-card p-7 text-center text-card-foreground shadow-sm sm:p-10"
          >
            <p className="text-sm font-semibold tracking-[0.14em] text-primary uppercase">
              500 · Internal server error
            </p>
            <h1
              id="global-error-heading"
              className="mt-4 font-heading text-3xl font-semibold tracking-tight sm:text-4xl"
            >
              Something unexpected happened.
            </h1>
            <p className="mt-4 leading-7 text-muted-foreground">
              Please try again. If the problem continues, return to the home
              page and try again later.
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
      </body>
    </html>
  );
}
