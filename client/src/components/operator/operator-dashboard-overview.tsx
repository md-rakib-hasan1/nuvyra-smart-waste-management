"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

interface OperatorDashboardData {
  year: number;
  overview: {
    totalAssignedRequests: number;
    newAssignedRequests: number;
    scheduledPickups: number;
    collectedRequests: number;
    completedRequests: number;
    totalCollectedWasteKg: number;
    totalRecyclableWeightKg: number;
    totalNonRecyclableWeightKg: number;
  };
  collectionStatistics: Array<{
    month: number;
    collectedRequests: number;
    collectedWeightKg: number;
  }>;
  categoryDistribution: Array<{
    categoryId: string;
    categoryName: string | null;
    collectedWeightKg: number;
  }>;
  recyclingWeightTotals: {
    recyclableWeightKg: number;
    nonRecyclableWeightKg: number;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function parseOperatorDashboard(value: unknown): OperatorDashboardData | null {
  if (!isRecord(value) || value.success !== true || !isRecord(value.data)) return null;
  const data = value.data;
  const overview = data.overview;
  const recycling = data.recyclingWeightTotals;
  if (
    !Number.isInteger(data.year) ||
    !isRecord(overview) ||
    !isRecord(recycling) ||
    !Array.isArray(data.collectionStatistics) ||
    !Array.isArray(data.categoryDistribution)
  ) return null;

  const overviewKeys = [
    "totalAssignedRequests",
    "newAssignedRequests",
    "scheduledPickups",
    "collectedRequests",
    "completedRequests",
    "totalCollectedWasteKg",
    "totalRecyclableWeightKg",
    "totalNonRecyclableWeightKg",
  ] as const;
  if (!overviewKeys.every((key) => isNonNegativeNumber(overview[key]))) return null;
  if (
    !isNonNegativeNumber(recycling.recyclableWeightKg) ||
    !isNonNegativeNumber(recycling.nonRecyclableWeightKg)
  ) return null;

  const collectionStatistics = data.collectionStatistics.map((row) => {
    if (
      !isRecord(row) || typeof row.month !== "number" || !Number.isInteger(row.month) || row.month < 1 || row.month > 12 ||
      !isNonNegativeNumber(row.collectedRequests) || !isNonNegativeNumber(row.collectedWeightKg)
    ) return null;
    return {
      month: row.month as number,
      collectedRequests: row.collectedRequests,
      collectedWeightKg: row.collectedWeightKg,
    };
  });
  if (collectionStatistics.some((row) => row === null)) return null;

  const categoryDistribution = data.categoryDistribution.map((row) => {
    if (
      !isRecord(row) || typeof row.categoryId !== "string" ||
      (row.categoryName !== null && typeof row.categoryName !== "string") ||
      !isNonNegativeNumber(row.collectedWeightKg)
    ) return null;
    return {
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      collectedWeightKg: row.collectedWeightKg,
    };
  });
  if (categoryDistribution.some((row) => row === null)) return null;

  return {
    year: data.year as number,
    overview: overview as OperatorDashboardData["overview"],
    collectionStatistics: collectionStatistics as OperatorDashboardData["collectionStatistics"],
    categoryDistribution: categoryDistribution as OperatorDashboardData["categoryDistribution"],
    recyclingWeightTotals: recycling as OperatorDashboardData["recyclingWeightTotals"],
  };
}

const numberFormatter = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const monthFormatter = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const monthLabel = (month: number, year: number) =>
  monthFormatter.format(new Date(Date.UTC(year, month - 1, 1)));

function DashboardSkeleton() {
  return (
    <div role="status" aria-live="polite" className="mx-auto grid w-full max-w-7xl gap-5">
      <span className="sr-only">Loading operator dashboard...</span>
      <Skeleton className="h-36 rounded-2xl" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-32 rounded-xl" />)}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-72 rounded-xl xl:col-span-2" />
      </div>
    </div>
  );
}

function EmptyChart({ children }: { children: string }) {
  return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function OperatorDashboardOverview() {
  const router = useRouter();
  const [data, setData] = useState<OperatorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }

    try {
      const response = await apiFetch<unknown>("/api/dashboard/operator", { token });
      const parsed = parseOperatorDashboard(response);
      if (!parsed) throw new Error("We received an unexpected operator dashboard response.");
      setData(parsed);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      const message = cause instanceof Error ? cause.message : "We could not load the operator dashboard.";
      setError(message);
      toast.error("Dashboard unavailable", { description: message });
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void loadDashboard(); });
    return () => cancelAnimationFrame(frame);
  }, [loadDashboard]);

  if (loading) return <DashboardSkeleton />;
  if (error || !data) {
    return (
      <section role="alert" className="mx-auto grid max-w-xl justify-items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="grid gap-2">
          <h2 className="text-lg font-semibold">Operator dashboard unavailable</h2>
          <p className="text-sm text-muted-foreground">{error ?? "Please try again."}</p>
        </div>
        <Button type="button" variant="outline" onClick={() => void loadDashboard()}>Try again</Button>
      </section>
    );
  }

  const { overview, collectionStatistics, categoryDistribution, recyclingWeightTotals } = data;
  const stats = [
    { label: "Total Assigned", value: numberFormatter.format(overview.totalAssignedRequests), note: "Requests assigned to you" },
    { label: "New Assigned", value: numberFormatter.format(overview.newAssignedRequests), note: "Approved requests" },
    { label: "Scheduled Pickups", value: numberFormatter.format(overview.scheduledPickups), note: "Pickups scheduled" },
    { label: "Collected Requests", value: numberFormatter.format(overview.collectedRequests), note: "Collection date recorded" },
    { label: "Completed Requests", value: numberFormatter.format(overview.completedRequests), note: "Recycling processed" },
    { label: "Actual Waste Collected", value: `${numberFormatter.format(overview.totalCollectedWasteKg)} kg`, note: "Recorded category weights" },
    { label: "Recyclable Waste", value: `${numberFormatter.format(overview.totalRecyclableWeightKg)} kg`, note: "Processed recycling weights" },
    { label: "Non-recyclable Waste", value: `${numberFormatter.format(overview.totalNonRecyclableWeightKg)} kg`, note: "Processed sorting weights" },
  ];
  const maxMonthlyWeight = Math.max(0, ...collectionStatistics.map((item) => item.collectedWeightKg));
  const maxCategoryWeight = Math.max(0, ...categoryDistribution.map((item) => item.collectedWeightKg));
  const recyclingMax = Math.max(recyclingWeightTotals.recyclableWeightKg, recyclingWeightTotals.nonRecyclableWeightKg);

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6">
      <header className="relative overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-secondary/40 px-5 py-6 shadow-sm sm:px-7 sm:py-8">
        <div aria-hidden="true" className="absolute -top-16 -right-12 size-48 rounded-full border border-primary/10" />
        <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">Operator workspace</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Collection overview</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Assigned work and recorded collection activity for {data.year}.</p>
      </header>

      <section aria-label="Operator collection metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item, index) => (
          <Card key={item.label} className="relative min-h-32 border-border/80 shadow-sm">
            <div aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${index % 2 === 0 ? "bg-primary" : "bg-deep-pine dark:bg-acid-lime"}`} />
            <CardHeader className="pb-0">
              <CardDescription>{item.label}</CardDescription>
              <CardTitle className="text-2xl tracking-tight sm:text-3xl">{item.value}</CardTitle>
            </CardHeader>
            <CardContent><p className="text-xs text-muted-foreground">{item.note}</p></CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Monthly Collection Statistics</CardTitle>
            <CardDescription>Requests with a recorded collection date and actual category weight in {data.year}</CardDescription>
          </CardHeader>
          <CardContent>
            {collectionStatistics.length === 0 ? <EmptyChart>No collections have been recorded this year.</EmptyChart> : (
              <ul aria-label={`Monthly collection statistics for ${data.year}`} className="grid gap-4">
                {collectionStatistics.map((item) => {
                  const width = maxMonthlyWeight > 0 ? (item.collectedWeightKg / maxMonthlyWeight) * 100 : 0;
                  return (
                    <li key={item.month}>
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                        <span className="font-medium">{monthLabel(item.month, data.year)}</span>
                        <span className="text-right text-muted-foreground">{item.collectedRequests} {item.collectedRequests === 1 ? "request" : "requests"} · {numberFormatter.format(item.collectedWeightKg)} kg</span>
                      </div>
                      <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${width}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Category Distribution</CardTitle>
            <CardDescription>Actual collected weight by category during {data.year}</CardDescription>
          </CardHeader>
          <CardContent>
            {categoryDistribution.length === 0 ? <EmptyChart>No category weights have been recorded this year.</EmptyChart> : (
              <ul aria-label={`Actual collected weight by category for ${data.year}`} className="grid gap-4">
                {categoryDistribution.map((item) => {
                  const width = maxCategoryWeight > 0 ? (item.collectedWeightKg / maxCategoryWeight) * 100 : 0;
                  return (
                    <li key={item.categoryId}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate font-medium">{item.categoryName ?? "Unnamed category"}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{numberFormatter.format(item.collectedWeightKg)} kg</span>
                      </div>
                      <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-deep-pine transition-[width] dark:bg-acid-lime" style={{ width: `${width}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Recyclable vs Non-recyclable</CardTitle>
            <CardDescription>Persisted weights for processed recycling categories</CardDescription>
          </CardHeader>
          <CardContent>
            {recyclingMax === 0 ? <EmptyChart>No processed recycling weights have been recorded.</EmptyChart> : (
              <ul aria-label="Processed recyclable and non-recyclable weight totals" className="grid gap-5 sm:grid-cols-2">
                <li>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm"><span className="font-medium">Recyclable</span><span className="tabular-nums text-muted-foreground">{numberFormatter.format(recyclingWeightTotals.recyclableWeightKg)} kg</span></div>
                  <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(recyclingWeightTotals.recyclableWeightKg / recyclingMax) * 100}%` }} /></div>
                </li>
                <li>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm"><span className="font-medium">Non-recyclable</span><span className="tabular-nums text-muted-foreground">{numberFormatter.format(recyclingWeightTotals.nonRecyclableWeightKg)} kg</span></div>
                  <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-deep-pine dark:bg-acid-lime" style={{ width: `${(recyclingWeightTotals.nonRecyclableWeightKg / recyclingMax) * 100}%` }} /></div>
                </li>
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
