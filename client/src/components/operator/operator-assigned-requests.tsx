"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

const PAGE_SIZE = 20;
const REQUEST_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "SCHEDULED",
  "COLLECTED",
  "REJECTED",
  "AWAITING_PAYMENT",
  "PAID",
  "COMPLETED",
] as const;
const SORT_FIELDS = [
  "createdAt",
  "preferredPickupDate",
  "confirmedPickupDate",
  "collectionDate",
  "status",
  "requestNumber",
] as const;
type RequestStatus = (typeof REQUEST_STATUSES)[number];
type SortField = (typeof SORT_FIELDS)[number];
type SortOrder = "asc" | "desc";

interface AssignedCategory {
  id: string;
  name: string;
  estimatedWeightKg: number;
}

interface AssignedRequest {
  id: string;
  requestNumber: string;
  customerName: string;
  pickupAddress: string;
  collectionAreaCity: string;
  collectionAreaName: string | null;
  preferredPickupDate: string;
  preferredTimeSlot: string;
  categories: AssignedCategory[];
  status: RequestStatus;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface AssignedRequestsResult {
  requests: AssignedRequest[];
  pagination: Pagination;
}

const selectClasses =
  "h-10 w-full rounded-lg border border-input bg-background px-3 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50 md:text-sm";
const dateFormatter = new Intl.DateTimeFormat("en", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const weightFormatter = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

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

function parseAssignedRequest(value: unknown): AssignedRequest | null {
  if (!isRecord(value)) return null;
  const {
    _id,
    requestNumber,
    customerName,
    pickupAddress,
    collectionAreaCity,
    collectionAreaId,
    preferredPickupDate,
    preferredTimeSlot,
    wasteCategories,
    status,
  } = value;
  if (
    typeof _id !== "string" || !_id.trim() ||
    typeof requestNumber !== "string" || !requestNumber.trim() ||
    typeof customerName !== "string" || !customerName.trim() ||
    typeof pickupAddress !== "string" || !pickupAddress.trim() ||
    typeof collectionAreaCity !== "string" || !collectionAreaCity.trim() ||
    typeof preferredPickupDate !== "string" || Number.isNaN(Date.parse(preferredPickupDate)) ||
    typeof preferredTimeSlot !== "string" || !preferredTimeSlot.trim() ||
    typeof status !== "string" || !REQUEST_STATUSES.includes(status as RequestStatus) ||
    !Array.isArray(wasteCategories)
  ) return null;

  let collectionAreaName: string | null = null;
  if (isRecord(collectionAreaId) && typeof collectionAreaId.name === "string") {
    collectionAreaName = collectionAreaId.name;
  }

  const categories: AssignedCategory[] = [];
  for (const value of wasteCategories) {
    if (!isRecord(value) || typeof value.estimatedWeightKg !== "number" || !Number.isFinite(value.estimatedWeightKg) || value.estimatedWeightKg < 0) {
      return null;
    }
    const populatedCategory = value.categoryId;
    if (!isRecord(populatedCategory) || typeof populatedCategory.name !== "string" || !populatedCategory.name.trim()) {
      return null;
    }
    const id = typeof populatedCategory._id === "string" ? populatedCategory._id : populatedCategory.id;
    if (typeof id !== "string" || !id.trim()) return null;
    categories.push({
      id,
      name: populatedCategory.name.trim(),
      estimatedWeightKg: value.estimatedWeightKg,
    });
  }

  return {
    id: _id,
    requestNumber: requestNumber.trim(),
    customerName: customerName.trim(),
    pickupAddress: pickupAddress.trim(),
    collectionAreaCity: collectionAreaCity.trim(),
    collectionAreaName,
    preferredPickupDate,
    preferredTimeSlot: preferredTimeSlot.trim(),
    categories,
    status: status as RequestStatus,
  };
}

function parseAssignedResponse(value: unknown): AssignedRequestsResult | null {
  if (!isRecord(value) || value.success !== true || !Array.isArray(value.data)) return null;
  const pagination = parsePagination(value.pagination);
  if (!pagination) return null;
  const requests: AssignedRequest[] = [];
  for (const entry of value.data) {
    const parsed = parseAssignedRequest(entry);
    if (!parsed) return null;
    requests.push(parsed);
  }
  return { requests, pagination };
}

function formatStatus(status: string): string {
  return status.split("_").map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(" ");
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : dateFormatter.format(date);
}

function statusVariant(status: RequestStatus) {
  if (status === "REJECTED") return "destructive" as const;
  if (status === "REQUESTED" || status === "AWAITING_PAYMENT") return "secondary" as const;
  if (status === "PAID" || status === "COMPLETED") return "default" as const;
  return "outline" as const;
}

function CategoryList({ categories }: { categories: AssignedCategory[] }) {
  if (categories.length === 0) return <span className="text-muted-foreground">No categories listed</span>;
  return (
    <ul className="grid gap-1">
      {categories.map((category) => (
        <li key={category.id} className="flex flex-wrap justify-between gap-x-3 text-sm">
          <span>{category.name}</span>
          <span className="text-muted-foreground">{weightFormatter.format(category.estimatedWeightKg)} kg estimated</span>
        </li>
      ))}
    </ul>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-3">
      <span className="sr-only">Loading assigned requests...</span>
      <div className="hidden rounded-xl border border-border p-4 md:block">
        <div className="grid gap-4">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-8 w-full" />)}</div>
      </div>
      <div className="grid gap-3 md:hidden">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-48 rounded-xl" />)}</div>
    </div>
  );
}

function PaginationFooter({
  page,
  pagination,
  onPrevious,
  onNext,
}: {
  page: number;
  pagination: Pagination;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const start = pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1;
  const end = Math.min(page * pagination.limit, pagination.total);
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">Showing {start}-{end} of {pagination.total} {pagination.total === 1 ? "request" : "requests"}</p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={onPrevious}>Previous</Button>
        <span className="text-sm text-muted-foreground">Page {page} of {Math.max(1, pagination.totalPages)}</span>
        <Button type="button" variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={onNext}>Next</Button>
      </div>
    </div>
  );
}

export function OperatorAssignedRequests() {
  const router = useRouter();
  const [requests, setRequests] = useState<AssignedRequest[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [status, setStatus] = useState<"" | RequestStatus>("");
  const [sortBy, setSortBy] = useState<SortField>("createdAt");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const activeQueryRef = useRef("");
  const expiredRef = useRef(false);

  const loadRequests = useCallback(async (queryString: string) => {
    let movingToValidPage = false;
    setLoading(true);
    setError(null);
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }
    try {
      const response = await apiFetch<unknown>(`/api/collection-requests/assigned?${queryString}`, { token });
      if (queryString !== activeQueryRef.current) return;
      const parsed = parseAssignedResponse(response);
      if (!parsed) {
        setError("We received an unexpected response from NUVYRA. Please try again.");
        return;
      }
      if (parsed.pagination.total > 0 && page > parsed.pagination.totalPages) {
        movingToValidPage = true;
        setPage(Math.max(1, parsed.pagination.totalPages));
        return;
      }
      setRequests(parsed.requests);
      setPagination(parsed.pagination);
    } catch (cause) {
      if (queryString !== activeQueryRef.current) return;
      if (cause instanceof ApiError && cause.status === 401) {
        if (!expiredRef.current) {
          expiredRef.current = true;
          clearAuthToken();
          toast.error("Session expired", { description: "Please sign in again." });
          router.replace("/login");
        }
        return;
      }
      setError(cause instanceof Error ? cause.message : "We could not load assigned requests. Check your connection and try again.");
    } finally {
      if (queryString === activeQueryRef.current && !movingToValidPage) setLoading(false);
    }
  }, [page, router]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (status) params.set("status", status);
    params.set("page", String(page));
    params.set("limit", String(PAGE_SIZE));
    params.set("sortBy", sortBy);
    params.set("sortOrder", sortOrder);
    const queryString = params.toString();
    activeQueryRef.current = queryString;
    const frame = requestAnimationFrame(() => { void loadRequests(queryString); });
    return () => cancelAnimationFrame(frame);
  }, [loadRequests, page, search, sortBy, sortOrder, status]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  function handleClearFilters() {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  }

  const filtered = search.length > 0 || status.length > 0;
  const sortLabels: Record<SortField, string> = {
    createdAt: "Request date",
    preferredPickupDate: "Preferred pickup date",
    confirmedPickupDate: "Confirmed pickup date",
    collectionDate: "Collection date",
    status: "Status",
    requestNumber: "Request number",
  };

  return (
    <div className="grid gap-4" aria-busy={loading}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <form role="search" onSubmit={handleSearchSubmit} className="grid flex-1 gap-2">
          <label htmlFor="assigned-search" className="text-sm font-medium">Search by request number</label>
          <div className="flex gap-2">
            <Input id="assigned-search" type="search" value={searchInput} autoComplete="off" placeholder="Enter a request number" className="flex-1" onChange={(event) => setSearchInput(event.target.value)} />
            <Button type="submit" variant="outline" className="shrink-0">Search</Button>
          </div>
        </form>
        <div className="grid gap-2 sm:grid-cols-2 lg:w-[26rem]">
          <div className="grid gap-2">
            <label htmlFor="assigned-status" className="text-sm font-medium">Status</label>
            <select id="assigned-status" className={selectClasses} value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as "" | RequestStatus); }}>
              <option value="">All statuses</option>
              {REQUEST_STATUSES.map((item) => <option key={item} value={item}>{formatStatus(item)}</option>)}
            </select>
          </div>
          <div className="grid gap-2">
            <label htmlFor="assigned-sort" className="text-sm font-medium">Sort by</label>
            <select id="assigned-sort" className={selectClasses} value={sortBy} onChange={(event) => { setPage(1); setSortBy(event.target.value as SortField); }}>
              {SORT_FIELDS.map((item) => <option key={item} value={item}>{sortLabels[item]}</option>)}
            </select>
          </div>
        </div>
        <div className="grid gap-2 sm:w-40">
          <label htmlFor="assigned-order" className="text-sm font-medium">Order</label>
          <select id="assigned-order" className={selectClasses} value={sortOrder} onChange={(event) => { setPage(1); setSortOrder(event.target.value as SortOrder); }}>
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </div>
      </div>

      {filtered || sortBy !== "createdAt" || sortOrder !== "desc" ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">
            {search ? `Matching ${search}` : filtered ? "Filtered assigned requests" : "Sorted assigned requests"}
            {status ? ` · ${formatStatus(status)}` : ""}
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={handleClearFilters}>Reset</Button>
        </div>
      ) : null}

      {loading ? <ListSkeleton /> : null}
      {!loading && error ? (
        <div role="alert" className="grid gap-4 rounded-xl border border-destructive/40 bg-destructive/5 p-6">
          <div className="grid gap-1.5"><h2 className="text-base font-semibold">Assigned requests unavailable</h2><p className="text-sm text-muted-foreground">{error}</p></div>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadRequests(activeQueryRef.current)}>Try again</Button>
        </div>
      ) : null}
      {!loading && !error && requests.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
          <h2 className="text-base font-semibold">{filtered ? "No requests match your filters" : "No assigned requests"}</h2>
          <p className="max-w-md text-sm text-muted-foreground">{filtered ? "Try a different request number or status, or reset the filters." : "Requests assigned to you will appear here."}</p>
          {filtered ? <Button type="button" variant="outline" onClick={handleClearFilters}>Reset filters</Button> : null}
        </div>
      ) : null}
      {!loading && !error && requests.length > 0 && pagination ? (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full min-w-[64rem] border-collapse text-left text-sm">
              <thead><tr className="border-b border-border bg-muted/60 text-xs tracking-wide text-muted-foreground uppercase">
                <th scope="col" className="px-4 py-3 font-medium">Request</th><th scope="col" className="px-4 py-3 font-medium">Customer</th><th scope="col" className="px-4 py-3 font-medium">Pickup location</th><th scope="col" className="px-4 py-3 font-medium">Preferred pickup</th><th scope="col" className="px-4 py-3 font-medium">Categories and estimated weight</th><th scope="col" className="px-4 py-3 font-medium">Status</th>
              </tr></thead>
              <tbody>{requests.map((request) => (
                <tr key={request.id} className="border-b border-border align-top last:border-b-0 hover:bg-muted/40">
                  <td className="px-4 py-3 font-mono text-xs font-semibold"><Link className="underline-offset-4 hover:underline" href={`/operator/requests/${request.id}`}>{request.requestNumber}</Link></td>
                  <td className="px-4 py-3 font-medium">{request.customerName}</td>
                  <td className="max-w-64 px-4 py-3"><p>{request.pickupAddress}</p><p className="mt-1 text-xs text-muted-foreground">{request.collectionAreaName ? `${request.collectionAreaName}, ` : ""}{request.collectionAreaCity}</p></td>
                  <td className="px-4 py-3 whitespace-nowrap"><p>{formatDate(request.preferredPickupDate)}</p><p className="mt-1 text-xs text-muted-foreground">{request.preferredTimeSlot}</p></td>
                  <td className="px-4 py-3"><CategoryList categories={request.categories} /></td>
                  <td className="px-4 py-3"><Badge variant={statusVariant(request.status)}>{formatStatus(request.status)}</Badge></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <ul className="grid gap-3 md:hidden">
            {requests.map((request) => (
              <li key={request.id}>
                <Card><CardContent className="grid gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2"><Link className="font-mono text-xs font-semibold underline-offset-4 hover:underline" href={`/operator/requests/${request.id}`}>{request.requestNumber}</Link><Badge variant={statusVariant(request.status)}>{formatStatus(request.status)}</Badge></div>
                  <p className="text-sm font-medium">{request.customerName}</p>
                  <div className="text-sm"><p>{request.pickupAddress}</p><p className="text-xs text-muted-foreground">{request.collectionAreaName ? `${request.collectionAreaName}, ` : ""}{request.collectionAreaCity}</p></div>
                  <p className="text-sm">Preferred: {formatDate(request.preferredPickupDate)} · {request.preferredTimeSlot}</p>
                  <div><p className="mb-1 text-xs font-medium text-muted-foreground">Categories and estimated weight</p><CategoryList categories={request.categories} /></div>
                </CardContent></Card>
              </li>
            ))}
          </ul>
          <PaginationFooter page={page} pagination={pagination} onPrevious={() => setPage((current) => Math.max(1, current - 1))} onNext={() => setPage((current) => current + 1)} />
        </>
      ) : null}
    </div>
  );
}
