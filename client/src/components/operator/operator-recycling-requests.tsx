"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

const PAGE_SIZE = 20;

interface RecyclingListCategory {
  id: string;
  name: string;
  actualWeightKg?: number;
}

interface RecyclingListRequest {
  id: string;
  requestNumber: string;
  customerName: string;
  pickupAddress: string;
  collectionAreaCity: string;
  collectionAreaName: string | null;
  collectionDate?: string;
  categories: RecyclingListCategory[];
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parsePagination(value: unknown): Pagination | null {
  if (!isRecord(value)) return null;
  const { page, limit, total, totalPages } = value;
  if (
    typeof page !== "number" || !Number.isInteger(page) || page < 1 ||
    typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 ||
    typeof total !== "number" || !Number.isInteger(total) || total < 0 ||
    typeof totalPages !== "number" || !Number.isInteger(totalPages) || totalPages < 0
  ) return null;
  return { page, limit, total, totalPages };
}

function parseRequest(value: unknown): RecyclingListRequest | null {
  if (!isRecord(value) || value.status !== "PAID" || !Array.isArray(value.wasteCategories)) return null;
  if (
    typeof value._id !== "string" || !value._id.trim() ||
    typeof value.requestNumber !== "string" || !value.requestNumber.trim() ||
    typeof value.customerName !== "string" || !value.customerName.trim() ||
    typeof value.pickupAddress !== "string" ||
    typeof value.collectionAreaCity !== "string" ||
    (value.collectionDate !== undefined && value.collectionDate !== null && (typeof value.collectionDate !== "string" || Number.isNaN(Date.parse(value.collectionDate))))
  ) return null;

  let collectionAreaName: string | null = null;
  if (isRecord(value.collectionAreaId) && typeof value.collectionAreaId.name === "string") {
    collectionAreaName = value.collectionAreaId.name;
  }

  const categories: RecyclingListCategory[] = [];
  for (const entry of value.wasteCategories) {
    if (!isRecord(entry) || !isRecord(entry.categoryId) || typeof entry.categoryId.name !== "string") return null;
    const id = typeof entry.categoryId._id === "string" ? entry.categoryId._id : entry.categoryId.id;
    if (typeof id !== "string" || !id.trim()) return null;
    if (entry.actualCollectedWeightKg !== undefined && (typeof entry.actualCollectedWeightKg !== "number" || !Number.isFinite(entry.actualCollectedWeightKg) || entry.actualCollectedWeightKg < 0)) return null;
    categories.push({
      id,
      name: entry.categoryId.name,
      ...(typeof entry.actualCollectedWeightKg === "number" ? { actualWeightKg: entry.actualCollectedWeightKg } : {}),
    });
  }

  return {
    id: value._id,
    requestNumber: value.requestNumber,
    customerName: value.customerName,
    pickupAddress: value.pickupAddress,
    collectionAreaCity: value.collectionAreaCity,
    collectionAreaName,
    ...(typeof value.collectionDate === "string" ? { collectionDate: value.collectionDate } : {}),
    categories,
  };
}

function parseResponse(value: unknown): { requests: RecyclingListRequest[]; pagination: Pagination } | null {
  if (!isRecord(value) || value.success !== true || !Array.isArray(value.data)) return null;
  const pagination = parsePagination(value.pagination);
  if (!pagination) return null;
  const requests: RecyclingListRequest[] = [];
  for (const entry of value.data) {
    const request = parseRequest(entry);
    if (!request) return null;
    requests.push(request);
  }
  return { requests, pagination };
}

const dateFormatter = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const weightFormatter = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

function formatDate(value?: string): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : dateFormatter.format(date);
}

function RecyclingCategories({ categories }: { categories: RecyclingListCategory[] }) {
  if (categories.length === 0) return <span className="text-muted-foreground">No categories returned</span>;
  return (
    <ul className="grid gap-1">
      {categories.map((category) => (
        <li key={category.id} className="flex flex-wrap justify-between gap-x-3 text-sm">
          <span>{category.name}</span>
          <span className="text-muted-foreground">
            {category.actualWeightKg === undefined ? "Actual weight not recorded" : `${weightFormatter.format(category.actualWeightKg)} kg actual`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-3">
      <span className="sr-only">Loading paid requests...</span>
      <div className="hidden rounded-xl border border-border p-4 md:block">
        <div className="grid gap-4">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-8 w-full" />)}</div>
      </div>
      <div className="grid gap-3 md:hidden">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-44 rounded-xl" />)}</div>
    </div>
  );
}

export function OperatorRecyclingRequests() {
  const router = useRouter();
  const [requests, setRequests] = useState<RecyclingListRequest[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const expiredRef = useRef(false);
  const requestVersionRef = useRef(0);

  const loadRequests = useCallback(async () => {
    const version = ++requestVersionRef.current;
    setLoading(true);
    setError(null);
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      setLoading(false);
      return;
    }
    try {
      const query = new URLSearchParams({ status: "PAID", page: String(page), limit: String(PAGE_SIZE) });
      const response = await apiFetch<unknown>(`/api/collection-requests/assigned?${query}`, { token });
      if (version !== requestVersionRef.current) return;
      const parsed = parseResponse(response);
      if (!parsed) throw new Error("We received an unexpected recycling queue response.");
      if ((parsed.pagination.total > 0 && page > parsed.pagination.totalPages) || (parsed.pagination.total === 0 && page !== 1)) {
        setPage(parsed.pagination.total > 0 ? Math.max(1, parsed.pagination.totalPages) : 1);
        return;
      }
      setRequests(parsed.requests);
      setPagination(parsed.pagination);
    } catch (cause) {
      if (version !== requestVersionRef.current) return;
      if (cause instanceof ApiError && cause.status === 401) {
        if (!expiredRef.current) {
          expiredRef.current = true;
          clearAuthToken();
          toast.error("Session expired", { description: "Please sign in again." });
          router.replace("/login");
        }
      } else {
        setError(cause instanceof Error ? cause.message : "We could not load paid collection requests.");
      }
    } finally {
      if (version === requestVersionRef.current) setLoading(false);
    }
  }, [page, router]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void loadRequests(); });
    return () => cancelAnimationFrame(frame);
  }, [loadRequests]);

  const end = pagination ? Math.min(page * pagination.limit, pagination.total) : 0;
  const start = pagination?.total ? (page - 1) * pagination.limit + 1 : 0;

  return (
    <section aria-label="Paid requests for waste sorting" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Paid collection requests</h2>
          <p className="text-sm text-muted-foreground">Requests assigned to you and ready for waste sorting.</p>
        </div>
        {pagination ? <Badge variant="secondary">{pagination.total} {pagination.total === 1 ? "request" : "requests"}</Badge> : null}
      </div>

      {loading ? <ListSkeleton /> : null}
      {!loading && error ? (
        <div role="alert" className="grid gap-4 rounded-xl border border-destructive/40 bg-destructive/5 p-6">
          <div><h3 className="font-semibold">Recycling queue unavailable</h3><p className="mt-1 text-sm text-muted-foreground">{error}</p></div>
          <Button type="button" variant="outline" className="justify-self-start" onClick={() => void loadRequests()}>Try again</Button>
        </div>
      ) : null}
      {!loading && !error && requests.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
          <h3 className="font-semibold">No paid requests ready for recycling</h3>
          <p className="max-w-md text-sm text-muted-foreground">Assigned requests with paid collections will appear here.</p>
        </div>
      ) : null}

      {!loading && !error && requests.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full min-w-[58rem] border-collapse text-left text-sm">
              <thead><tr className="border-b border-border bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground"><th scope="col" className="px-4 py-3 font-medium">Request</th><th scope="col" className="px-4 py-3 font-medium">Customer</th><th scope="col" className="px-4 py-3 font-medium">Pickup location</th><th scope="col" className="px-4 py-3 font-medium">Collection date</th><th scope="col" className="px-4 py-3 font-medium">Categories and actual weight</th><th scope="col" className="px-4 py-3 font-medium">Status</th></tr></thead>
              <tbody>{requests.map((request) => (
                <tr key={request.id} className="border-b border-border align-top last:border-0 hover:bg-muted/40">
                  <td className="px-4 py-3 font-mono text-xs font-semibold"><Link className="underline-offset-4 hover:underline" href={`/operator/recycling/${request.id}`}>{request.requestNumber}</Link></td>
                  <td className="px-4 py-3 font-medium">{request.customerName}</td>
                  <td className="max-w-64 px-4 py-3"><p>{request.pickupAddress}</p><p className="mt-1 text-xs text-muted-foreground">{[request.collectionAreaName, request.collectionAreaCity].filter(Boolean).join(", ")}</p></td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(request.collectionDate)}</td>
                  <td className="px-4 py-3"><RecyclingCategories categories={request.categories} /></td>
                  <td className="px-4 py-3"><Badge variant="default">PAID</Badge></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <ul className="grid gap-3 md:hidden">
            {requests.map((request) => (
              <li key={request.id}><Card><CardContent className="grid gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2"><Link className="font-mono text-xs font-semibold underline-offset-4 hover:underline" href={`/operator/recycling/${request.id}`}>{request.requestNumber}</Link><Badge variant="default">PAID</Badge></div>
                <p className="text-sm font-medium">{request.customerName}</p>
                <div className="text-sm"><p>{request.pickupAddress}</p><p className="text-xs text-muted-foreground">{[request.collectionAreaName, request.collectionAreaCity].filter(Boolean).join(", ")}</p></div>
                <p className="text-sm">Collection date: {formatDate(request.collectionDate)}</p>
                <div><p className="mb-1 text-xs font-medium text-muted-foreground">Categories and actual weight</p><RecyclingCategories categories={request.categories} /></div>
              </CardContent></Card></li>
            ))}
          </ul>
        </>
      ) : null}

      {!loading && !error && pagination ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">Showing {start}-{end} of {pagination.total} requests</p>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
            <span className="text-sm text-muted-foreground">Page {page} of {Math.max(1, pagination.totalPages)}</span>
            <Button type="button" variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>Next</Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
