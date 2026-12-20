import { connection } from "next/server";
import {
  Card,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";

interface ActiveWasteCategory {
  _id: string;
  name: string;
  description: string;
  imageUrl: string;
  isActive: true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isActiveWasteCategory(
  value: unknown,
): value is ActiveWasteCategory {
  return (
    isRecord(value) &&
    typeof value._id === "string" &&
    typeof value.name === "string" &&
    typeof value.description === "string" &&
    typeof value.imageUrl === "string" &&
    value.isActive === true
  );
}

function parseCategories(value: unknown): ActiveWasteCategory[] | null {
  if (
    !isRecord(value) ||
    value.success !== true ||
    !Array.isArray(value.data) ||
    !value.data.every(isActiveWasteCategory)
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

type CategoryLoadResult =
  | { status: "success"; categories: ActiveWasteCategory[] }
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

export async function ActiveCategoryGrid() {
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

        return (
          <Card
            key={category._id}
            className="h-full border-border/75 bg-card transition-transform motion-safe:duration-200 hover:-translate-y-1 hover:shadow-md"
          >
            <div
              aria-hidden="true"
              className="aspect-[16/10] bg-gradient-to-br from-secondary via-muted to-accent/30 bg-cover bg-center"
              style={
                imageUrl
                  ? { backgroundImage: `url("${imageUrl}")` }
                  : undefined
              }
            />
            <CardHeader className="gap-2">
              <h3 className="font-heading text-xl font-semibold text-card-foreground">
                {category.name}
              </h3>
              <CardDescription className="leading-6">
                {category.description}
              </CardDescription>
            </CardHeader>
          </Card>
        );
      })}
    </div>
  );
}
