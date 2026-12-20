import Link from "next/link";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Learn why NUVYRA exists: making household and business waste collection easier, supporting organized collection and recycling, and encouraging responsible waste disposal.",
};

const purposePoints = [
  {
    number: "01",
    title: "Make collection easier",
    description:
      "Households and businesses get a clear path from a collection request to a completed pickup, with the details kept in one place.",
  },
  {
    number: "02",
    title: "Support organized collection and recycling",
    description:
      "Requests, active waste categories and recycling information stay connected, so materials are handled with more structure at every stage.",
  },
  {
    number: "03",
    title: "Encourage responsible disposal",
    description:
      "Guidance on accepted categories and simple preparation habits helps people dispose of everyday waste more thoughtfully.",
  },
];

const roles = [
  {
    title: "Customers",
    description:
      "Households and businesses explore the active waste categories, send a pickup request with descriptions and estimated amounts, and follow it through review, collection and final details.",
  },
  {
    title: "Collection operators",
    description:
      "Assigned operators arrange the pickup schedule, collect the materials, and record the collected amounts for each completed request.",
  },
  {
    title: "Administrators",
    description:
      "Admins oversee the service behind the scenes, helping keep requests, categories and the collection workflow organized for everyone involved.",
  },
];

const benefits = [
  {
    title: "Waste has a clearer next step",
    description:
      "A simple request path makes it easier to arrange collection instead of setting materials aside with no plan.",
  },
  {
    title: "Materials stay better separated",
    description:
      "Category guidance helps people sort and prepare materials before pickup, which keeps recycling options open.",
  },
  {
    title: "Good habits become repeatable",
    description:
      "Following active categories and local guidance turns responsible disposal into a routine rather than a one-off effort.",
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

function SectionHeading({
  eyebrow,
  title,
  description,
  centered = false,
}: {
  eyebrow: string;
  title: string;
  description: string;
  centered?: boolean;
}) {
  return (
    <div
      className={`mb-10 max-w-2xl ${centered ? "mx-auto text-center" : ""}`}
    >
      <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
        {eyebrow}
      </p>
      <h2 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
        {description}
      </p>
    </div>
  );
}

export default function About() {
  return (
    <main className="flex-1">
      <section className="relative isolate overflow-hidden bg-deep-pine text-cloud">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage:
              'url("https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=2400&q=85")',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-deep-pine via-deep-pine/90 to-deep-pine/45"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1.15fr_0.85fr] lg:px-8 lg:py-32">
          <div className="max-w-3xl">
            <Badge className="mb-6 border border-cloud/20 bg-deep-pine/50 px-3 py-1 text-acid-lime backdrop-blur">
              About NUVYRA
            </Badge>
            <h1 className="font-heading text-4xl leading-tight font-semibold tracking-tight text-cloud sm:text-5xl lg:text-6xl">
              Waste collection, made easier for everyone.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-cloud/85 sm:text-xl">
              NUVYRA brings households, businesses, collection operators and
              administrators onto one platform, so requests stay organized,
              collections run smoothly, and everyday waste gets a more
              responsible next step.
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
                  Built for homes and businesses.
                </p>
                <p className="mt-2 leading-7 text-cloud/80">
                  Whether it is household waste or everyday business waste,
                  the platform keeps the request, the collection and the
                  recycling details in one workflow.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section
        aria-labelledby="purpose-heading"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
      >
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          <div>
            <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
              Our purpose
            </p>
            <h2
              id="purpose-heading"
              className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
            >
              Why NUVYRA exists.
            </h2>
            <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
              Waste is part of daily life at home and at work. The difficult
              part is arranging collection, knowing what is accepted, and
              keeping materials organized for recycling. NUVYRA exists to
              simplify that process and make responsible disposal easier to
              keep up with.
            </p>
          </div>
          <ul className="grid gap-5">
            {purposePoints.map((point) => (
              <li key={point.number}>
                <Card className="h-full border-border/75 bg-card">
                  <CardHeader className="gap-4">
                    <span className="flex size-11 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">
                      {point.number}
                    </span>
                    <h3 className="font-heading text-xl font-semibold text-card-foreground">
                      {point.title}
                    </h3>
                    <p className="text-sm leading-6 text-muted-foreground">
                      {point.description}
                    </p>
                  </CardHeader>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="roles-heading" className="bg-secondary/45">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <SectionHeading
            eyebrow="The platform"
            title="One workflow, three roles."
            description="NUVYRA connects the people who request a pickup, the teams that carry it out, and the admins who keep the service organized."
          />
          <div className="grid gap-5 md:grid-cols-3">
            {roles.map((role, index) => (
              <Card
                key={role.title}
                className="h-full border-border/75 bg-card transition-transform motion-safe:duration-200 hover:-translate-y-1 hover:shadow-md"
              >
                <CardHeader className="gap-4">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="font-heading text-xl font-semibold text-card-foreground">
                    {role.title}
                  </h3>
                  <p className="text-sm leading-6 text-muted-foreground">
                    {role.description}
                  </p>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="benefits-heading"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
      >
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <SectionHeading
              eyebrow="Environmental benefits"
              title="Better disposal habits, one request at a time."
              description="When collection is easier to organize, it becomes easier for people to keep waste out of the wrong place and give materials a better next step."
            />
            <ul className="space-y-4">
              {benefits.map((benefit) => (
                <li key={benefit.title} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-2 size-2 shrink-0 rounded-full bg-primary"
                  />
                  <span className="leading-7 text-foreground">
                    <span className="font-semibold">{benefit.title}</span>
                    {" — "}
                    {benefit.description}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <Card className="border-border/75 bg-card p-6 sm:p-8">
            <div className="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
              <LeafIcon />
            </div>
            <h3 className="mt-5 font-heading text-2xl font-semibold text-card-foreground">
              Recycling starts before the pickup.
            </h3>
            <p className="mt-3 leading-7 text-muted-foreground">
              Checking the active categories, keeping materials separate where
              practical, and following local guidance all help the collected
              material arrive with useful information attached. Small
              preparation steps make the whole workflow work better.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link href="/waste-categories" className="gap-2">
                Browse waste categories
                <ArrowIcon />
              </Link>
            </Button>
          </Card>
        </div>
      </section>

      <section className="bg-muted/55">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:px-8">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
            <LeafIcon />
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
              Shared responsibility
            </p>
            <h2 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Customers, operators and admins on the same page.
            </h2>
            <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
              Each request moves through the same stages: it is created,
              reviewed, assigned to an operator, collected, and completed with
              its final details. Because everyone works from the same
              information, collection stays organized and waste handling stays
              transparent from start to finish.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-deep-pine text-cloud">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-16 sm:px-6 sm:py-20 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-acid-lime uppercase">
              Take the next step
            </p>
            <h2 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              Make thoughtful waste collection part of your routine.
            </h2>
            <p className="mt-4 leading-7 text-cloud/80">
              Learn how the service works or sign in to begin a collection
              request.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/services">Explore Services</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-cloud/45 bg-deep-pine/35 text-cloud hover:bg-deep-pine/65 hover:text-cloud"
            >
              <Link href="/login">Request Pickup</Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
