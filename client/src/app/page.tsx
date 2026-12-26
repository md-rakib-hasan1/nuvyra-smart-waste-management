
import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { ActiveCategoryGrid } from "@/components/home/active-categories";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const reasons = [
  {
    number: "01",
    title: "A clear request path",
    description:
      "Create a collection request and follow its progress through the platform.",
  },
  {
    number: "02",
    title: "Guidance based on active categories",
    description:
      "Choose from the waste categories currently accepted for collection.",
  },
  {
    number: "03",
    title: "Collection and recycling in one workflow",
    description:
      "Keep collection details and recycling information connected to the request.",
  },
];

const steps = [
  {
    title: "Explore accepted categories",
    description:
      "Review the active waste categories and choose the materials you want collected.",
  },
  {
    title: "Send a pickup request",
    description:
      "Share the collection details and estimated amounts for your selected waste.",
  },
  {
    title: "Your request is reviewed",
    description:
      "The request moves through review before an operator is assigned and pickup is arranged.",
  },
  {
    title: "Collection is recorded",
    description:
      "The assigned operator schedules the pickup and records the collected amounts.",
  },
  {
    title: "Review the final details",
    description:
      "Check the final collection fee, complete payment, and view recycling information as the request is completed.",
  },
];

const preparationTips = [
  "Check the active categories before creating a request.",
  "Keep different materials separate where practical and follow local guidance.",
  "Include clear item descriptions and realistic estimated amounts.",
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

export default function Home() {
  return (
    <main className="flex-1">
      <section className="relative isolate overflow-hidden bg-deep-pine text-cloud">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: 'url("/images/banners/home-hero.jpg")',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-deep-pine via-deep-pine/90 to-deep-pine/45"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1.15fr_0.85fr] lg:px-8 lg:py-32">
          <div className="max-w-3xl">
            <Badge className="mb-6 border border-cloud/20 bg-deep-pine/50 px-3 py-1 text-acid-lime backdrop-blur">
              A more thoughtful way to manage waste
            </Badge>
            <h1 className="font-heading text-4xl leading-tight font-semibold tracking-tight text-cloud sm:text-5xl lg:text-6xl">
              Turn everyday waste into a better next step.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-cloud/85 sm:text-xl">
              Request collection for accepted materials, follow the process,
              and make room for more responsible waste habits in your community.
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
                  Start with what you can sort.
                </p>
                <p className="mt-2 leading-7 text-cloud/80">
                  Explore the active categories, prepare materials thoughtfully,
                  and use the platform to request a collection.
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
            Explore active waste categories
          </h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
            Category availability comes from the NUVYRA collection service.
            Check what is currently accepted before making a request.
          </p>
        </div>
        <Suspense fallback={<CategoryGridLoading />}>
          <ActiveCategoryGrid />
        </Suspense>
      </section>

      <section className="bg-secondary/45">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <SectionHeading
            eyebrow="Why NUVYRA"
            title="A clearer path from collection to better habits."
            description="NUVYRA brings the essential steps of a collection request together, so customers can make informed requests and follow their progress."
          />
          <div className="grid gap-5 md:grid-cols-3">
            {reasons.map((reason) => (
              <Card
                key={reason.number}
                className="h-full border-border/75 bg-card transition-transform motion-safe:duration-200 hover:-translate-y-1 hover:shadow-md"
              >
                <CardHeader className="gap-4">
                  <span className="flex size-11 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">
                    {reason.number}
                  </span>
                  <h3 className="font-heading text-xl font-semibold text-card-foreground">
                    {reason.title}
                  </h3>
                  <p className="text-sm leading-6 text-muted-foreground">
                    {reason.description}
                  </p>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionHeading
          eyebrow="How it works"
          title="Five steps to a completed request."
          description="The platform keeps each stage connected, from choosing accepted materials to reviewing the final collection and recycling details."
          centered
        />
        <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step, index) => (
            <li key={step.title}>
              <Card className="h-full border-border/75">
                <CardHeader className="gap-4">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="font-heading text-lg font-semibold text-card-foreground">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-6 text-muted-foreground">
                    {step.description}
                  </p>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-muted/55">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:px-8">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl shadow-sm">
            <Image
              src="/images/banners/about-community.jpg"
              alt="Community supporting a cleaner environment"
              fill
              sizes="(max-width: 1024px) 100vw, 45vw"
              className="object-cover"
            />
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
              Recycling awareness
            </p>
            <h2 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Better recycling begins before collection.
            </h2>
            <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
              When practical, keep materials separate, follow local recycling
              guidance, and check the active categories before requesting a
              pickup. Accepted materials can vary, so use the category
              information on this page as your starting point.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <SectionHeading
              eyebrow="Before your pickup"
              title="A little preparation helps keep requests clear."
              description="Use these simple reminders when getting ready to create a collection request."
            />
            <ul className="space-y-4">
              {preparationTips.map((tip) => (
                <li key={tip} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-2 size-2 shrink-0 rounded-full bg-primary"
                  />
                  <span className="leading-7 text-foreground">{tip}</span>
                </li>
              ))}
            </ul>
          </div>
          <Card className="border-border/75 bg-card p-6 sm:p-8">
            <div className="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
              <LeafIcon />
            </div>
            <h3 className="mt-5 font-heading text-2xl font-semibold text-card-foreground">
              Choose information over guesswork.
            </h3>
            <p className="mt-3 leading-7 text-muted-foreground">
              If you are unsure whether an item is accepted, review the
              available category details before including it in a request.
              Clear descriptions and estimates help the collection process
              start with useful information.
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
