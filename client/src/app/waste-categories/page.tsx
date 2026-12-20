import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ActiveCategoryCatalog } from "@/components/waste-categories/category-catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Waste Categories",
  description:
    "Browse the active waste categories NUVYRA currently collects, with category images, descriptions and per-kilogram rates from the collection service.",
};

const ratePoints = [
  {
    title: "See the rate upfront",
    description:
      "Every category lists its price per kilogram alongside its image and description.",
  },
  {
    title: "Rates are recorded with your request",
    description:
      "When a collection request is created, each chosen category's rate is saved with it.",
  },
  {
    title: "The final fee follows actual weight",
    description:
      "The completed collection fee is calculated from the weight actually collected at the recorded rate.",
  },
];

function ArrowIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-4"
      fill="none"
      focusable="false"
      viewBox="0 0 24 24"
    >
      <path
        d="M5 12h14m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function LeafIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-7"
      fill="none"
      focusable="false"
      viewBox="0 0 32 32"
    >
      <path
        d="M26.5 5.5C17 5.5 8 8.5 8 18c0 4.7 3.2 7.5 7.2 7.5 8.8 0 11.3-10.2 11.3-20Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="M5.5 27c3.4-6.2 8.2-10.5 15-14"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function CategoryGridLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading active waste categories"
      className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <Card key={index} className="overflow-hidden">
          <Skeleton className="aspect-[16/10] w-full rounded-none" />
          <CardHeader className="gap-3">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="mt-2 h-10 w-full" />
          </CardHeader>
        </Card>
      ))}
    </div>
  );
}

export default function WasteCategories() {
  return (
    <main className="flex-1">
      <section className="relative isolate overflow-hidden bg-deep-pine text-cloud">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage:
              'url("https://images.unsplash.com/photo-1447752875215-b2761acb3c5d?auto=format&fit=crop&w=2400&q=85")',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-deep-pine via-deep-pine/90 to-deep-pine/45"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1.15fr_0.85fr] lg:px-8 lg:py-32">
          <div className="max-w-3xl">
            <Badge className="mb-6 border border-cloud/20 bg-deep-pine/50 px-3 py-1 text-acid-lime backdrop-blur">
              Waste categories
            </Badge>
            <h1 className="font-heading text-4xl leading-tight font-semibold tracking-tight text-cloud sm:text-5xl lg:text-6xl">
              See what you can send for collection.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-cloud/85 sm:text-xl">
              Category images, descriptions and per-kilogram rates come
              straight from the NUVYRA collection service, so you always
              browse what is currently accepted.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="gap-2">
                <Link href="/login">
                  Request Pickup
                  <ArrowIcon />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-cloud/45 bg-deep-pine/35 text-cloud hover:bg-deep-pine/65 hover:text-cloud"
              >
                <Link href="/services">Explore Services</Link>
              </Button>
            </div>
          </div>

          <Card className="border-cloud/20 bg-deep-pine/55 text-cloud shadow-none backdrop-blur-md">
            <CardContent className="flex items-start gap-4 p-6 sm:p-8">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-acid-lime text-deep-pine">
                <LeafIcon />
              </span>
              <div>
                <p className="font-heading text-xl font-semibold">
                  Always current.
                </p>
                <p className="mt-2 leading-7 text-cloud/80">
                  Availability comes from the live category service. If a
                  category is no longer accepted for collection, it will not
                  appear here.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section
        aria-labelledby="categories-heading"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
      >
        <div className="mb-9 max-w-2xl">
          <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
            Accepted materials
          </p>
          <h2
            id="categories-heading"
            className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
          >
            Active waste categories.
          </h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
            Category availability comes from the NUVYRA collection service.
            Open a category to see its details and rate before making a
            request.
          </p>
        </div>
        <Suspense fallback={<CategoryGridLoading />}>
          <ActiveCategoryCatalog />
        </Suspense>
      </section>

      <section aria-labelledby="rates-heading" className="bg-secondary/45">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:px-8">
          <div>
            <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
              Rates and fees
            </p>
            <h2
              id="rates-heading"
              className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
            >
              How category pricing works.
            </h2>
            <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
              Each category carries a per-kilogram rate, so the cost of a
              collection starts with information you can see before you
              request a pickup.
            </p>
          </div>
          <ul className="space-y-4">
            {ratePoints.map((point) => (
              <li key={point.title} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-2 size-2 shrink-0 rounded-full bg-primary"
                />
                <span className="leading-7 text-foreground">
                  <span className="font-semibold">{point.title}</span>
                  {" — "}
                  {point.description}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-deep-pine text-cloud">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-16 sm:px-6 sm:py-20 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-acid-lime uppercase">
              Take the next step
            </p>
            <h2 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              Found your categories? Request a pickup.
            </h2>
            <p className="mt-4 leading-7 text-cloud/80">
              Sign in to create a collection request with the materials you
              want collected.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="gap-2">
              <Link href="/login">
                Request Pickup
                <ArrowIcon />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-cloud/45 bg-deep-pine/35 text-cloud hover:bg-deep-pine/65 hover:text-cloud"
            >
              <Link href="/services">Explore Services</Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
