"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
interface FooterCategory {
  id: string;
  name: string;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
export function FooterCategoryLinks() {
  const [categories, setCategories] = useState<FooterCategory[]>([]);
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  useEffect(() => {
    let cancelled = false;
    async function loadCategories() {
      try {
        const response = await fetch("/api/categories/active", {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Category request failed");
        const result: unknown = await response.json();
        if (
          !isRecord(result) ||
          result.success !== true ||
          !Array.isArray(result.data)
        ) {
          throw new Error("Invalid category response");
        }
        const items = result.data.flatMap((item) => {
          if (
            isRecord(item) &&
            typeof item._id === "string" &&
            typeof item.name === "string" &&
            item.isActive === true
          ) {
            return [{ id: item._id, name: item.name }];
          }
          return [];
        });
        if (!cancelled) {
          setCategories(items);
          setStatus("success");
        }
      } catch {
        if (!cancelled) setStatus("error");
      }
    }
    void loadCategories();
    return () => {
      cancelled = true;
    };
  }, []);
  if (status === "loading") {
    return <p className="mt-4 text-sm text-muted-foreground">Loading categories...</p>;
  }
  if (status === "error") {
    return <p className="mt-4 text-sm text-muted-foreground">Categories are currently unavailable.</p>;
  }
  if (categories.length === 0) {
    return <p className="mt-4 text-sm text-muted-foreground">No active categories available.</p>;
  }
  return (
    <ul className="mt-4 grid gap-3">
      {categories.map((category) => (
        <li key={category.id}>
          <Link
            href="/waste-categories"
            className="text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {category.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
