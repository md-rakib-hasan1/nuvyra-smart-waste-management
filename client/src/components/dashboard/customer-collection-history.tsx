"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import { formatCurrency } from "@/lib/format-currency";

interface CollectionCategory {
  name: string;
  estimatedWeightKg: number;
}

interface CompletedRequest {
  id: string;
  requestNumber: string;
  createdAt: string;
  preferredPickupDate: string;
  categories: CollectionCategory[];
  estimatedCollectionFee: number;
  status: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const PAGE_SIZE = 20;
const dateFormatter = new Intl.DateTimeFormat("en", {
  year: "numeric",
  month: "short",
  day: "numeric",
});
const numberFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 2,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function parsePagination(value: unknown): Pagination | null {
  if (!isRecord(value)) return null;
  const { page, limit, total, totalPages } = value;
  if (
    !isInteger(page) ||
    !isInteger(limit) ||
    !isInteger(total) ||
    !isInteger(totalPages)
  ) return null;
  return { page, limit, total, totalPages };
}

function parseCompletedRequest(value: unknown): CompletedRequest | null {
  if (!isRecord(value) || !Array.isArray(value.wasteCategories)) return null;
  if (
    typeof value._id !== "string" ||
    value._id.length === 0 ||
    typeof value.requestNumber !== "string" ||
    typeof value.createdAt !== "string" ||
    typeof value.preferredPickupDate !== "string" ||
    typeof value.estimatedCollectionFee !== "number" ||
    !Number.isFinite(value.estimatedCollectionFee) ||
    value.status !== "COMPLETED" ||
    value.wasteCategories.length === 0
  ) return null;

  const categories: CollectionCategory[] = [];
  for (const entry of value.wasteCategories) {
    if (
      !isRecord(entry) ||
      !isRecord(entry.categoryId) ||
      typeof entry.categoryId.name !== "string" ||
      typeof entry.estimatedWeightKg !== "number" ||
      !Number.isFinite(entry.estimatedWeightKg)
    ) return null;
    categories.push({
      name: entry.categoryId.name,
      estimatedWeightKg: entry.estimatedWeightKg,
    });
  }

  return {
    id: value._id,
    requestNumber: value.requestNumber,
    createdAt: value.createdAt,
    preferredPickupDate: value.preferredPickupDate,
    categories,
    estimatedCollectionFee: value.estimatedCollectionFee,
    status: value.status,
  };
}

function parseHistory(value: unknown): { requests: CompletedRequest[]; pagination: Pagination } | null {
  if (!isRecord(value) || !Array.isArray(value.data)) return null;
  const pagination = parsePagination(value.pagination);
  if (!pagination) return null;
  const requests: CompletedRequest[] = [];
  for (const item of value.data) {
    const parsed = parseCompletedRequest(item);
    if (!parsed) return null;
    requests.push(parsed);
  }
  return { requests, pagination };
}

function formatRequestDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : dateFormatter.format(date);
}

function formatPickupDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

function formatStatus(status: string): string {
  return status.split("_").map((word) => word.charAt(0) + word.slice(1).toLowerCase()).join(" ");
}

function HistorySkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4">
      <span className="sr-only">Loading collection history...</span>
      <Skeleton className="h-24 rounded-xl" />
      <div className="hidden rounded-xl border p-4 lg:grid lg:gap-4">
        {[0, 1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-10 w-full" />)}
      </div>
      <div className="grid gap-3 lg:hidden">
        {[0, 1, 2].map((row) => <Skeleton key={row} className="h-44 rounded-xl" />)}
      </div>
    </div>
  );
}

export function CustomerCollectionHistory() {
  const router = useRouter();
  const [requests, setRequests] = useState<CompletedRequest[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }

    let pageCorrectionPending = false;
    try {
      const result = await apiFetch<unknown>(
        `/api/collection-requests/mine?status=COMPLETED&page=${page}&limit=${PAGE_SIZE}`,
        { token },
      );
      const parsed = parseHistory(result);
      if (!parsed) throw new Error("We received an unexpected collection history response.");
      if (parsed.pagination.total > 0 && parsed.pagination.totalPages < 1) {
        throw new Error("We received invalid collection history pagination metadata.");
      }
      if (
        parsed.requests.length === 0 &&
        parsed.pagination.total > 0 &&
        page > parsed.pagination.totalPages
      ) {
        pageCorrectionPending = true;
        setPage(Math.max(1, parsed.pagination.totalPages));
        return;
      }
      setRequests(parsed.requests);
      setPagination(parsed.pagination);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      const message = cause instanceof Error
        ? cause.message
        : "Could not load collection history.";
      setError(message);
      toast.error("Collection history unavailable", { description: message });
    } finally {
      if (!pageCorrectionPending) setLoading(false);
    }
  }, [page, router]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void loadHistory(); });
    return () => cancelAnimationFrame(frame);
  }, [loadHistory]);

  if (loading) return <HistorySkeleton />;
  if (error || !pagination) {
    return (
      <section role="alert" className="mx-auto grid max-w-xl justify-items-center gap-4 rounded-xl border border-border bg-card p-8 text-center">
        <div><h2 className="font-semibold">We could not load your collection history</h2><p className="mt-2 text-sm text-muted-foreground">{error ?? "Please try again."}</p></div>
        <Button type="button" variant="outline" onClick={() => void loadHistory()}>Try again</Button>
      </section>
    );
  }

  if (pagination.total === 0) {
    return (
      <div className="mx-auto grid w-full max-w-7xl gap-6">
        <HistoryHeading />
        <Card><CardContent className="grid justify-items-center gap-3 px-5 py-10 text-center">
          <h2 className="text-lg font-semibold">No completed collections yet</h2>
          <p className="max-w-md text-sm text-muted-foreground">Completed collection requests will appear here when they are recorded.</p>
          <Button asChild><Link href="/dashboard/requests/new">Request Pickup</Link></Button>
        </CardContent></Card>
      </div>
    );
  }

  const start = (page - 1) * pagination.limit + 1;
  const end = Math.min(page * pagination.limit, pagination.total);
  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6">
      <HistoryHeading />
      <Card>
        <CardHeader>
          <CardTitle>Completed Collections</CardTitle>
          <CardDescription>Weights shown here are estimates. Open a request to view recorded actual weights, collection date, and recycling details.</CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No completed collections are available on this page.</p>
          ) : (
            <>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[60rem] text-left text-sm">
                  <thead><tr className="border-b text-xs text-muted-foreground"><th scope="col" className="pb-3 font-medium">Request</th><th scope="col" className="pb-3 font-medium">Request date</th><th scope="col" className="pb-3 font-medium">Preferred pickup</th><th scope="col" className="pb-3 font-medium">Waste categories</th><th scope="col" className="pb-3 text-right font-medium">Estimated fee</th><th scope="col" className="pb-3 font-medium">Status</th><th scope="col" className="pb-3 text-right font-medium">Details</th></tr></thead>
                  <tbody>{requests.map((request) => <tr key={request.id} className="border-b align-top last:border-0"><td className="py-3 font-mono text-xs">{request.requestNumber}</td><td className="py-3 whitespace-nowrap">{formatRequestDate(request.createdAt)}</td><td className="py-3 whitespace-nowrap">{formatPickupDate(request.preferredPickupDate)}</td><td className="py-3"><ul className="grid gap-1">{request.categories.map((category, index) => <li key={`${category.name}-${index}`}>{category.name} <span className="text-xs text-muted-foreground">(estimated {numberFormatter.format(category.estimatedWeightKg)} kg)</span></li>)}</ul></td><td className="py-3 text-right tabular-nums">{formatCurrency(request.estimatedCollectionFee)}</td><td className="py-3"><Badge variant="default">{formatStatus(request.status)}</Badge></td><td className="py-3 text-right"><Button asChild size="sm" variant="outline"><Link href={`/dashboard/requests/${encodeURIComponent(request.id)}`}>View Details</Link></Button></td></tr>)}</tbody>
                </table>
              </div>
              <ul className="grid gap-3 lg:hidden">
                {requests.map((request) => (
                  <li key={request.id} className="rounded-xl border border-border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2"><span className="font-mono text-xs font-semibold">{request.requestNumber}</span><Badge variant="default">{formatStatus(request.status)}</Badge></div>
                    <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                      <div><dt className="text-xs text-muted-foreground">Request date</dt><dd className="mt-1">{formatRequestDate(request.createdAt)}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Preferred pickup</dt><dd className="mt-1">{formatPickupDate(request.preferredPickupDate)}</dd></div>
                      <div className="col-span-2"><dt className="text-xs text-muted-foreground">Waste categories (estimated weights)</dt><dd className="mt-1"><ul className="grid gap-1">{request.categories.map((category, index) => <li key={`${category.name}-${index}`}>{category.name}: {numberFormatter.format(category.estimatedWeightKg)} kg estimated</li>)}</ul></dd></div>
                      <div><dt className="text-xs text-muted-foreground">Estimated fee</dt><dd className="mt-1 tabular-nums">{formatCurrency(request.estimatedCollectionFee)}</dd></div>
                    </dl>
                    <Button asChild variant="outline" size="sm" className="mt-4 w-full"><Link href={`/dashboard/requests/${encodeURIComponent(request.id)}`}>View Details</Link></Button>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">Showing {start}-{end} of {pagination.total} {pagination.total === 1 ? "collection" : "collections"}</p>
                <div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button><span className="text-sm text-muted-foreground">Page {page} of {Math.max(1, pagination.totalPages)}</span><Button type="button" variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button></div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function HistoryHeading() {
  return (
    <header className="rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-secondary/35 px-5 py-6 shadow-sm sm:px-7 sm:py-8">
      <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">Customer account</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Collection History</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">Review your completed collection requests and their recorded details.</p>
    </header>
  );
}
