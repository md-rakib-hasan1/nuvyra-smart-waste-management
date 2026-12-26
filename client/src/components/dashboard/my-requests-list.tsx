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
import { formatCurrency } from "@/lib/format-currency";

// ---------------------------------------------------------------------------
// Types and constants (response shape verified against the backend source)
// ---------------------------------------------------------------------------

type PaymentStatus = "UNPAID" | "PAID";

/** The backend's existing collection request status values. */
const REQUEST_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "SCHEDULED",
  "COLLECTED",
  "REJECTED",
  "AWAITING_PAYMENT",
  "PAID",
  "COMPLETED",
  "CANCELLED",
] as const;

const PAGE_SIZE = 10;

interface RequestCategorySummary {
  name: string;
  estimatedWeightKg: number;
}

interface RequestSummary {
  id: string;
  requestNumber: string;
  createdAt: string;
  preferredPickupDate: string;
  categories: RequestCategorySummary[];
  estimatedCollectionFee: number;
  status: string;
  paymentStatus: PaymentStatus | null;
}

interface RequestsPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

type LoadStatus = "loading" | "ready" | "error";

type StatusBadgeVariant = "default" | "secondary" | "destructive" | "outline";

/** Mirrors the native select shell used by the pickup request form. */
const selectClasses =
  "h-10 w-full rounded-lg border border-input bg-background px-3 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50 md:text-sm";

const dateFormatter = new Intl.DateTimeFormat("en", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

const numberFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 2,
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parsePagination(value: unknown): RequestsPagination | null {
  if (!isRecord(value)) {
    return null;
  }
  const { page, limit, total, totalPages } = value;
  if (
    typeof page !== "number" ||
    !Number.isInteger(page) ||
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    typeof total !== "number" ||
    !Number.isInteger(total) ||
    typeof totalPages !== "number" ||
    !Number.isInteger(totalPages)
  ) {
    return null;
  }
  return { page, limit, total, totalPages };
}

function parseRequestSummary(value: unknown): RequestSummary | null {
  if (!isRecord(value)) {
    return null;
  }
  const {
    _id,
    requestNumber,
    createdAt,
    preferredPickupDate,
    wasteCategories,
    estimatedCollectionFee,
    status,
    paymentStatus,
  } = value;

  if (typeof _id !== "string" || _id.length === 0) {
    return null;
  }
  if (typeof requestNumber !== "string" || requestNumber.trim().length === 0) {
    return null;
  }
  if (typeof createdAt !== "string") {
    return null;
  }
  if (typeof preferredPickupDate !== "string") {
    return null;
  }
  if (typeof status !== "string" || status.length === 0) {
    return null;
  }
  if (
    typeof estimatedCollectionFee !== "number" ||
    !Number.isFinite(estimatedCollectionFee)
  ) {
    return null;
  }
  if (!Array.isArray(wasteCategories) || wasteCategories.length === 0) {
    return null;
  }

  const categories: RequestCategorySummary[] = [];
  for (const entry of wasteCategories) {
    if (!isRecord(entry)) {
      return null;
    }
    const { categoryId, estimatedWeightKg } = entry;
    if (
      typeof estimatedWeightKg !== "number" ||
      !Number.isFinite(estimatedWeightKg)
    ) {
      return null;
    }
    // `categoryId` is populated by the backend with `{ name }`.
    if (
      !isRecord(categoryId) ||
      typeof categoryId.name !== "string" ||
      categoryId.name.trim().length === 0
    ) {
      return null;
    }
    categories.push({
      name: categoryId.name.trim(),
      estimatedWeightKg,
    });
  }

  return {
    id: _id,
    requestNumber: requestNumber.trim(),
    createdAt,
    preferredPickupDate,
    categories,
    estimatedCollectionFee,
    status,
    paymentStatus:
      paymentStatus === "UNPAID" || paymentStatus === "PAID"
        ? paymentStatus
        : null,
  };
}

/** Strictly validates `GET /api/collection-requests/mine` data. */
function parseRequestsResponse(data: unknown): {
  requests: RequestSummary[];
  pagination: RequestsPagination;
} | null {
  if (!isRecord(data) || !Array.isArray(data.data)) {
    return null;
  }
  const pagination = parsePagination(data.pagination);
  if (!pagination) {
    return null;
  }

  const requests: RequestSummary[] = [];
  for (const item of data.data) {
    const parsed = parseRequestSummary(item);
    if (!parsed) {
      return null;
    }
    requests.push(parsed);
  }
  return { requests, pagination };
}

function describeLoadError(error: unknown): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  return "We could not reach NUVYRA. Check your connection and try again.";
}

/** `AWAITING_PAYMENT` -> `Awaiting Payment`. */
function formatStatusLabel(status: string): string {
  return status
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return dateFormatter.format(date);
}

function categoryNames(request: RequestSummary): string {
  return request.categories.map((category) => category.name).join(", ");
}

/** Sum of estimated weights, rounded like the backend fee calculation. */
function formatTotalWeight(request: RequestSummary): string {
  const total = request.categories.reduce(
    (sum, category) => sum + category.estimatedWeightKg,
    0
  );
  return numberFormatter.format(Math.round((total + Number.EPSILON) * 100) / 100);
}

function statusBadgeVariant(status: string): StatusBadgeVariant {
  switch (status) {
    case "REJECTED":
      return "destructive";
    case "CANCELLED":
      return "outline";
    case "REQUESTED":
    case "AWAITING_PAYMENT":
      return "secondary";
    case "APPROVED":
    case "SCHEDULED":
    case "COLLECTED":
    case "PAID":
    case "COMPLETED":
      return "default";
    default:
      return "outline";
  }
}

function PaymentBadge({ paymentStatus }: { paymentStatus: PaymentStatus }) {
  const paid = paymentStatus === "PAID";
  return (
    <Badge variant={paid ? "default" : "outline"}>
      {paid ? "Paid" : "Unpaid"}
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Presentational pieces
// ---------------------------------------------------------------------------

function LoadFailure({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="grid gap-4 rounded-xl border border-destructive/40 bg-destructive/5 p-6"
    >
      <div className="grid gap-1.5">
        <h2 className="text-base font-semibold text-foreground">
          We could not load your requests
        </h2>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4">
      <span className="sr-only">Loading your collection requests…</span>
      <div className="hidden overflow-hidden rounded-xl border border-border md:block">
        <div className="border-b border-border bg-muted/60 px-4 py-3">
          <Skeleton className="h-3 w-40" />
        </div>
        <div className="grid gap-4 px-4 py-4">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
        </div>
      </div>
      <div className="grid gap-3 md:hidden">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="grid gap-3 rounded-xl border border-border p-4"
          >
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyState({
  filtered,
  onClearFilters,
}: {
  filtered: boolean;
  onClearFilters: () => void;
}) {
  return (
    <div className="grid justify-items-center gap-4 rounded-xl border border-border bg-card px-6 py-10 text-center">
      <div className="grid gap-2">
        <h2 className="text-base font-semibold text-foreground">
          {filtered
            ? "No requests match your filters"
            : "No collection requests yet"}
        </h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {filtered
            ? "Try a different request number, or clear the filters to see every request."
            : "Once you request a pickup, it will appear here so you can follow every step."}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {filtered ? (
          <Button type="button" variant="outline" onClick={onClearFilters}>
            Clear filters
          </Button>
        ) : null}
        <Button asChild>
          <Link href="/dashboard/requests/new">Request Pickup</Link>
        </Button>
      </div>
    </div>
  );
}

function RequestsTable({ requests }: { requests: RequestSummary[] }) {
  return (
    <div className="hidden overflow-hidden rounded-xl border border-border md:block">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/60 text-xs tracking-wide text-muted-foreground uppercase">
            <th scope="col" className="px-4 py-3 font-medium">
              Request #
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Request date
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Categories
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              Est. weight
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              Est. fee
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Status
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Payment
            </th>
          </tr>
        </thead>
        <tbody>
          {requests.map((request) => (
            <tr
              key={request.id}
              className="border-b border-border align-top last:border-b-0 hover:bg-muted/40"
            >
              <td className="px-4 py-3 font-mono text-xs font-semibold break-all text-foreground sm:text-sm">
                <Link className="underline-offset-4 hover:underline" href={`/dashboard/requests/${request.id}`}>
                  {request.requestNumber}
                </Link>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <div className="font-medium text-foreground">
                  {formatDate(request.createdAt)}
                </div>
                <div className="text-xs text-muted-foreground">
                  Pickup {formatDate(request.preferredPickupDate)}
                </div>
              </td>
              <td className="px-4 py-3 text-muted-foreground">
                <span
                  className="line-clamp-2 max-w-40"
                  title={categoryNames(request)}
                >
                  {categoryNames(request)}
                </span>
              </td>
              <td className="px-4 py-3 text-right whitespace-nowrap text-muted-foreground">
                {formatTotalWeight(request)} kg
              </td>
              <td className="px-4 py-3 text-right font-medium whitespace-nowrap text-foreground">
                {formatCurrency(request.estimatedCollectionFee)}
              </td>
              <td className="px-4 py-3">
                <Badge variant={statusBadgeVariant(request.status)}>
                  {formatStatusLabel(request.status)}
                </Badge>
              </td>
              <td className="px-4 py-3">
                {request.paymentStatus ? (
                  <PaymentBadge paymentStatus={request.paymentStatus} />
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RequestsCardList({ requests }: { requests: RequestSummary[] }) {
  return (
    <div className="grid gap-3 md:hidden">
      {requests.map((request) => (
        <Card key={request.id}>
          <CardContent className="grid gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="font-mono text-xs font-semibold break-all text-foreground sm:text-sm">
                <Link className="underline-offset-4 hover:underline" href={`/dashboard/requests/${request.id}`}>
                  {request.requestNumber}
                </Link>
              </span>
              <Badge variant={statusBadgeVariant(request.status)}>
                {formatStatusLabel(request.status)}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Requested {formatDate(request.createdAt)} · Pickup{" "}
              {formatDate(request.preferredPickupDate)}
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Categories</dt>
                <dd className="text-foreground">
                  {categoryNames(request)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Est. weight</dt>
                <dd className="text-foreground">
                  {formatTotalWeight(request)} kg
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Est. fee</dt>
                <dd className="font-medium text-foreground">
                  {formatCurrency(request.estimatedCollectionFee)}
                </dd>
              </div>
              {request.paymentStatus ? (
                <div className="col-span-2">
                  <dt className="text-xs text-muted-foreground">Payment</dt>
                  <dd>
                    <PaymentBadge paymentStatus={request.paymentStatus} />
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      ))}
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
  pagination: RequestsPagination;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const start = (page - 1) * pagination.limit + 1;
  const end = Math.min(page * pagination.limit, pagination.total);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        {`Showing ${start}–${end} of ${pagination.total} ${
          pagination.total === 1 ? "request" : "requests"
        }`}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={onPrevious}
        >
          Previous
        </Button>
        <span className="text-sm text-muted-foreground">
          {`Page ${page} of ${Math.max(1, pagination.totalPages)}`}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= pagination.totalPages}
          onClick={onNext}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

export function MyRequestsList() {
  const router = useRouter();

  const [loadStatus, setLoadStatus] = useState<LoadStatus>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [requests, setRequests] = useState<RequestSummary[]>([]);
  const [pagination, setPagination] = useState<RequestsPagination | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const sessionExpiredRef = useRef(false);
  /** Query string of the filter/page combination currently on screen. */
  const activeQueryRef = useRef("");
  const inFlightRef = useRef<{ query: string; promise: Promise<void> } | null>(
    null
  );

  const handleSessionExpired = useCallback(() => {
    if (sessionExpiredRef.current) {
      return;
    }
    sessionExpiredRef.current = true;
    clearAuthToken();
    toast.error("Session expired", {
      description: "Please sign in again.",
    });
    router.replace("/login");
  }, [router]);

  const loadRequests = useCallback(
    async (queryString: string) => {
      setLoadStatus("loading");
      setLoadError(null);

      try {
        const token = getAuthToken();
        if (!token) {
          handleSessionExpired();
          return;
        }

        // The customer id is never sent: the backend derives it from this
        // session token (`GET /api/collection-requests/mine`).
        const data = await apiFetch<unknown>(
          `/api/collection-requests/mine?${queryString}`,
          { token }
        );

        // A newer filter/page superseded this request; drop the stale data.
        if (queryString !== activeQueryRef.current) {
          return;
        }

        const parsed = parseRequestsResponse(data);
        if (!parsed) {
          setLoadStatus("error");
          setLoadError(
            "We received an unexpected response from NUVYRA. Please try again."
          );
          return;
        }

        // Page beyond the end (data shrank): go back to the first page.
        if (
          parsed.requests.length === 0 &&
          parsed.pagination.total > 0 &&
          Number(new URLSearchParams(queryString).get("page") ?? "1") > 1
        ) {
          setPage(1);
          return;
        }

        setRequests(parsed.requests);
        setPagination(parsed.pagination);
        setLoadStatus("ready");
      } catch (error) {
        if (queryString !== activeQueryRef.current) {
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          handleSessionExpired();
          return;
        }
        setLoadStatus("error");
        setLoadError(describeLoadError(error));
      }
    },
    [handleSessionExpired]
  );

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) {
      params.set("search", search);
    }
    if (statusFilter) {
      params.set("status", statusFilter);
    }
    params.set("page", String(page));
    params.set("limit", String(PAGE_SIZE));
    params.set("sortBy", "createdAt");
    params.set("sortOrder", sortOrder);
    const queryString = params.toString();
    activeQueryRef.current = queryString;

    // Reuse the in-flight load for an identical query (Strict Mode's
    // second effect run) and start a fresh one when filters change.
    let pending = inFlightRef.current;
    if (!pending || pending.query !== queryString) {
      const started = {
        query: queryString,
        promise: loadRequests(queryString),
      };
      pending = started;
      inFlightRef.current = started;
    }
    const current = pending;
    void current.promise.then(() => {
      if (inFlightRef.current === current) {
        inFlightRef.current = null;
      }
    });
  }, [loadRequests, search, statusFilter, sortOrder, page]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  function handleStatusChange(event: React.ChangeEvent<HTMLSelectElement>) {
    setPage(1);
    setStatusFilter(event.target.value);
  }

  function handleSortChange(event: React.ChangeEvent<HTMLSelectElement>) {
    setPage(1);
    setSortOrder(event.target.value === "asc" ? "asc" : "desc");
  }

  function handleRetry() {
    void loadRequests(activeQueryRef.current);
  }

  function handleClearFilters() {
    setSearchInput("");
    setSearch("");
    setStatusFilter("");
    setPage(1);
  }

  function handlePreviousPage() {
    setPage((current) => Math.max(1, current - 1));
  }

  function handleNextPage() {
    setPage((current) => current + 1);
  }

  const isFiltered = search.length > 0 || statusFilter.length > 0;

  return (
    <div className="grid gap-4" aria-busy={loadStatus === "loading"}>
      {/* Toolbar ------------------------------------------------------- */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <form
          role="search"
          onSubmit={handleSearchSubmit}
          className="grid flex-1 gap-2"
        >
          <label
            htmlFor="requests-search"
            className="text-sm font-medium text-foreground"
          >
            Search by request number
          </label>
          <div className="flex gap-2">
            <Input
              id="requests-search"
              type="search"
              placeholder="Enter a request number"
              value={searchInput}
              autoComplete="off"
              className="flex-1"
              onChange={(event) => setSearchInput(event.target.value)}
            />
            <Button type="submit" variant="outline" className="shrink-0">
              Search
            </Button>
          </div>
        </form>

        <div className="grid gap-2 md:w-48">
          <label
            htmlFor="requests-status"
            className="text-sm font-medium text-foreground"
          >
            Status
          </label>
          <select
            id="requests-status"
            className={selectClasses}
            value={statusFilter}
            onChange={handleStatusChange}
          >
            <option value="">All statuses</option>
            {REQUEST_STATUSES.map((status) => (
              <option key={status} value={status}>
                {formatStatusLabel(status)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-2 md:w-44">
          <label
            htmlFor="requests-sort"
            className="text-sm font-medium text-foreground"
          >
            Sort by date
          </label>
          <select
            id="requests-sort"
            className={selectClasses}
            value={sortOrder}
            onChange={handleSortChange}
          >
            <option value="desc">Newest first</option>
            <option value="asc">Oldest first</option>
          </select>
        </div>
      </div>

      {isFiltered ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">
            {search ? `Matching “${search}”` : "All request numbers"}
            {statusFilter ? ` · ${formatStatusLabel(statusFilter)}` : ""}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClearFilters}
          >
            Clear filters
          </Button>
        </div>
      ) : null}

      {/* Body ---------------------------------------------------------- */}
      {loadStatus === "loading" ? <ListSkeleton /> : null}

      {loadStatus === "error" ? (
        <LoadFailure
          message={
            loadError ?? "Your collection requests could not be loaded."
          }
          onRetry={handleRetry}
        />
      ) : null}

      {loadStatus === "ready" && requests.length === 0 ? (
        <EmptyState filtered={isFiltered} onClearFilters={handleClearFilters} />
      ) : null}

      {loadStatus === "ready" && requests.length > 0 && pagination ? (
        <>
          <RequestsTable requests={requests} />
          <RequestsCardList requests={requests} />
          <PaginationFooter
            page={page}
            pagination={pagination}
            onPrevious={handlePreviousPage}
            onNext={handleNextPage}
          />
        </>
      ) : null}
    </div>
  );
}
