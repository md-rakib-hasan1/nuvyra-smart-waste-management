import { connection } from "next/server";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";

interface ActiveCategory {
  _id: string;
  name: string;
  description: string;
  imageUrl: string;
  isActive: true;
  pricePerKg?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isActiveCategory(value: unknown): value is ActiveCategory {
  if (
    !isRecord(value) ||
    typeof value._id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.description !== "string" ||
    typeof value.imageUrl !== "string" ||
    value.isActive !== true
  ) {
    return false;
  }

  if (
    value.pricePerKg !== undefined &&
    (typeof value.pricePerKg !== "number" ||
      !Number.isFinite(value.pricePerKg) ||
      value.pricePerKg < 0)
  ) {
    return false;
  }

  return true;
}

function parseCategories(value: unknown): ActiveCategory[] | null {
  if (
    !isRecord(value) ||
    value.success !== true ||
    !Array.isArray(value.data) ||
    !value.data.every(isActiveCategory)
  ) {
    return null;
  }

  return value.data;
}

function getImageUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function formatPricePerKg(price: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(
    price,
  );
}

type CategoryLoadResult =
  | { status: "success"; categories: ActiveCategory[] }
  | { status: "error" };

async function loadActiveCategories(): Promise<CategoryLoadResult> {
  try {
    const apiBaseUrl =
      process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000";
    const endpoint = new URL("/api/categories/active", apiBaseUrl);
    const response = await fetch(endpoint, { cache: "no-store" });

    if (!response.ok) {
      return { status: "error" };
    }

    const categories = parseCategories(await response.json());
    return categories
      ? { status: "success", categories }
      : { status: "error" };
  } catch {
    return { status: "error" };
  }
}

function CategoryMessage({
  title,
  description,
  role,
}: {
  title: string;
  description: string;
  role: "alert" | "status";
}) {
  return (
    <div
      role={role}
      className="rounded-2xl border border-border bg-card px-6 py-8 text-center"
    >
      <h3 className="font-heading text-lg font-semibold text-card-foreground">
        {title}
      </h3>
      <p className="mx-auto mt-2 max-w-xl leading-7 text-muted-foreground">
        {description}
      </p>
    </div>
  );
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

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-4 shrink-0 transition-transform"
      fill="none"
      focusable="false"
      viewBox="0 0 16 16"
    >
      <path
        d="m4 6 4 4 4-4"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export async function ActiveCategoryCatalog() {
  await connection();
  const result = await loadActiveCategories();

  if (result.status === "error") {
    return (
      <CategoryMessage
        role="alert"
        title="Categories could not be loaded"
        description="The category service is unavailable right now. Please try again later."
      />
    );
  }

  if (result.categories.length === 0) {
    return (
      <CategoryMessage
        role="status"
        title="No active categories are available"
        description="Please check back later for waste categories currently accepted for collection."
      />
    );
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {result.categories.map((category) => {
        const imageUrl = getImageUrl(category.imageUrl);
        const price = category.pricePerKg;

        return (
          <Card
            key={category._id}
            className="h-full border-border/75 bg-card transition-transform motion-safe:duration-200 hover:-translate-y-1 hover:shadow-md"
          >
            <div className="relative">
              <div
                aria-hidden={imageUrl ? undefined : true}
                aria-label={
                  imageUrl ? `${category.name} category image` : undefined
                }
                role={imageUrl ? "img" : undefined}
                className="aspect-[16/10] bg-gradient-to-br from-secondary via-muted to-accent/30 bg-cover bg-center"
                style={
                  imageUrl
                    ? { backgroundImage: `url("${imageUrl}")` }
                    : undefined
                }
              />
              {price !== undefined && (
                <Badge className="absolute top-3 left-3 border border-cloud/20 bg-deep-pine/85 px-2.5 text-acid-lime backdrop-blur">
                  {formatPricePerKg(price)} per kg
                </Badge>
              )}
            </div>
            <CardHeader className="gap-2">
              <h3 className="font-heading text-xl font-semibold text-card-foreground">
                {category.name}
              </h3>
              <CardDescription className="leading-6">
                {category.description}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <details className="group rounded-xl border border-border/75 bg-secondary/40 px-4 py-2">
                <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-lg text-sm font-medium text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card [&::-webkit-details-marker]:hidden">
                  <span>View category details</span>
                  <span className="group-open:rotate-180">
                    <ChevronIcon />
                  </span>
                </summary>
                <div className="space-y-4 border-t border-border py-3">
                  <dl className="space-y-2 text-sm">
                    {price !== undefined && (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">
                          Price per kilogram
                        </dt>
                        <dd className="font-medium text-foreground">
                          {formatPricePerKg(price)}
                        </dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Status</dt>
                      <dd className="font-medium text-foreground">
                        Active for collection
                      </dd>
                    </div>
                  </dl>
                  <Button asChild size="sm" className="w-full gap-2">
                    <Link href="/login">
                      Request Pickup
                      <ArrowIcon />
                    </Link>
                  </Button>
                </div>
              </details>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
