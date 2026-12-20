import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ActiveCategoryGrid } from "@/components/home/active-categories";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Services",
  description:
    "Explore NUVYRA's waste collection and recycling services: pickup requests for households and businesses, active waste categories, scheduled collection, final fees and recycling details.",
};

const services = [
  {
    title: "Collection requests",
    description:
      "Households and businesses send a pickup request with item descriptions and estimated amounts, then follow its progress on the platform.",
    icon: "clipboard",
  },
  {
    title: "Active waste categories",
    description:
      "Browse the waste categories currently accepted for collection, so requests start with materials the service can pick up.",
    icon: "grid",
  },
  {
    title: "Review and assignment",
    description:
      "Each request moves through review before an operator is assigned and the pickup is arranged.",
    icon: "shield",
  },
  {
    title: "Scheduled collection",
    description:
      "The assigned operator schedules the pickup, collects the materials, and records the collected amounts.",
    icon: "calendar",
  },
  {
    title: "Final fee and payment",
    description:
      "Once the collection is recorded, review the final collection fee, complete payment, and see the request through.",
    icon: "card",
  },
  {
    title: "Recycling details",
    description:
      "Recycling information stays connected to the request, so the final details include what happens to the collected materials.",
    icon: "recycle",
  },
] as const;

const processSteps = [
  {
    title: "Create a request",
    description:
      "Choose active categories and share clear item descriptions with estimated amounts.",
  },
  {
    title: "Review and assignment",
    description:
      "The request is reviewed before an operator is assigned to the pickup.",
  },
  {
    title: "Collection recorded",
    description:
      "The assigned operator schedules the pickup and records the collected amounts.",
  },
  {
    title: "Final details",
    description:
      "Review the final collection fee, complete payment, and view recycling information.",
  },
];

type ServiceIconName = (typeof services)[number]["icon"];

function ServiceIcon({ name }: { name: ServiceIconName }) {
  const commonProps = {
    "aria-hidden": true as const,
    className: "size-6",
    fill: "none" as const,
    focusable: "false" as const,
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
  };

  switch (name) {
    case "clipboard":
      return (
        <svg {...commonProps}>
          <path d="M9 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2" />
          <rect height="4" rx="1" width="8" x="8" y="2" />
          <path d="M9 12h6M9 16h4" />
        </svg>
      );
    case "grid":
      return (
        <svg {...commonProps}>
          <rect height="7" rx="1.5" width="7" x="3" y="3" />
          <rect height="7" rx="1.5" width="7" x="14" y="3" />
          <rect height="7" rx="1.5" width="7" x="3" y="14" />
          <rect height="7" rx="1.5" width="7" x="14" y="14" />
        </svg>
      );
    case "shield":
      return (
        <svg {...commonProps}>
          <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...commonProps}>
          <rect height="16" rx="2" width="18" x="3" y="5" />
          <path d="M8 3v4M16 3v4M3 11h18" />
        </svg>
      );
    case "card":
      return (
        <svg {...commonProps}>
          <rect height="14" rx="2" width="20" x="2" y="5" />
          <path d="M2 10h20" />
        </svg>
      );
    case "recycle":
      return (
        <svg {...commonProps}>
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
          <path d="M21 3v5h-5" />
        </svg>
      );
  }
}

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
          </CardHeader>
        </Card>
      ))}
    </div>
  );
}

export default function Services() {
  return (
    <main className="flex-1">
      <section className="relative isolate overflow-hidden bg-deep-pine text-cloud">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage:
              'url("https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?auto=format&fit=crop&w=2400&q=85")',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-deep-pine via-deep-pine/90 to-deep-pine/45"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1.15fr_0.85fr] lg:px-8 lg:py-32">
          <div className="max-w-3xl">
            <Badge className="mb-6 border border-cloud/20 bg-deep-pine/50 px-3 py-1 text-acid-lime backdrop-blur">
              Our services
            </Badge>
            <h1 className="font-heading text-4xl leading-tight font-semibold tracking-tight text-cloud sm:text-5xl lg:text-6xl">
              Collection and recycling, in one clear workflow.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-cloud/85 sm:text-xl">
              NUVYRA helps households and businesses request waste collection,
              keeps operators and admins working from the same information, and
              carries recycling details through to the final request.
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
                <Link href="/waste-categories">Browse waste categories</Link>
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
                  One request, start to finish.
                </p>
                <p className="mt-2 leading-7 text-cloud/80">
                  Create a pickup request, follow it through review and
                  collection, and review the final fee, payment and recycling
                  details in the same place.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section
        aria-labelledby="services-heading"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
      >
        <div className="mb-10 max-w-2xl">
          <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
            What we offer
          </p>
          <h2
            id="services-heading"
            className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
          >
            The services behind every pickup.
          </h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
            Each part of the platform supports one goal: making everyday waste
            collection easier to organize and easier to complete responsibly.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => (
            <Card
              key={service.title}
              className="h-full border-border/75 bg-card transition-transform motion-safe:duration-200 hover:-translate-y-1 hover:shadow-md"
            >
              <CardHeader className="gap-4">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                  <ServiceIcon name={service.icon} />
                </span>
                <h3 className="font-heading text-xl font-semibold text-card-foreground">
                  {service.title}
                </h3>
                <CardDescription className="leading-6">
                  {service.description}
                </CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="process-heading" className="bg-secondary/45">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
              The process
            </p>
            <h2
              id="process-heading"
              className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
            >
              From request to recycling.
            </h2>
            <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
              The platform keeps each stage connected, so everyone involved
              works from the same request details.
            </p>
          </div>
          <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {processSteps.map((step, index) => (
              <li key={step.title} className="flex flex-col gap-4">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="font-heading text-lg font-semibold text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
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
            Browse what we currently collect.
          </h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
            Category availability comes from the NUVYRA collection service.
            Check what is currently accepted before making a request.
          </p>
        </div>
        <Suspense fallback={<CategoryGridLoading />}>
          <ActiveCategoryGrid />
        </Suspense>
        <div className="mt-8">
          <Button asChild variant="outline" className="gap-2">
            <Link href="/waste-categories">
              Browse waste categories
              <ArrowIcon />
            </Link>
          </Button>
        </div>
      </section>

      <section className="bg-deep-pine text-cloud">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-16 sm:px-6 sm:py-20 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-acid-lime uppercase">
              Ready when you are
            </p>
            <h2 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              Request your next collection with NUVYRA.
            </h2>
            <p className="mt-4 leading-7 text-cloud/80">
              Sign in to create a pickup request, or review the services first
              to see how the process works.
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
              <Link href="/waste-categories">Browse waste categories</Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
