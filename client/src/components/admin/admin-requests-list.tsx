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
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import { formatCurrency } from "@/lib/format-currency";

const REQUEST_FILTER_STATUSES = ["REQUESTED", "APPROVED", "SCHEDULED", "COLLECTED", "REJECTED", "AWAITING_PAYMENT", "PAID", "COMPLETED"] as const;
const REQUEST_DISPLAY_STATUSES = [...REQUEST_FILTER_STATUSES, "CANCELLED"] as const;
const PAYMENT_STATUSES = ["UNPAID", "PAID"] as const;
const SORT_FIELDS = ["createdAt", "preferredPickupDate", "confirmedPickupDate", "status", "requestNumber"] as const;
const PAGE_SIZE = 20;
type RequestStatus = (typeof REQUEST_DISPLAY_STATUSES)[number];
type RequestSort = (typeof SORT_FIELDS)[number];
type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

interface RequestRow {
  id: string;
  requestNumber: string;
  customerName: string;
  createdAt: string;
  preferredPickupDate: string;
  categories: Array<{ categoryId: string; estimatedWeightKg: number }>;
  estimatedCollectionFee: number;
  status: RequestStatus;
  paymentStatus: PaymentStatus;
}
interface Pagination { page: number; limit: number; total: number; totalPages: number }

const selectClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const numberFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const dateOnlyFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const timestampFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function parseDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(Date.parse(value)); }
function formatStatus(value: string) { return value.split("_").map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(" "); }
function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "COMPLETED" || status === "PAID") return "default";
  if (status === "REJECTED" || status === "CANCELLED") return "destructive";
  if (status === "REQUESTED" || status === "AWAITING_PAYMENT") return "secondary";
  return "outline";
}
function requestId(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value;
  if (isRecord(value) && typeof value._id === "string" && value._id.trim()) return value._id;
  return null;
}
function parsePagination(value: unknown): Pagination | null {
  if (!isRecord(value)) return null;
  const { page, limit, total, totalPages } = value;
  if (typeof page !== "number" || !Number.isInteger(page) || page < 1 || typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || typeof total !== "number" || !Number.isInteger(total) || total < 0 || typeof totalPages !== "number" || !Number.isInteger(totalPages) || totalPages !== Math.ceil(total / limit)) return null;
  return { page, limit, total, totalPages };
}
function parseRequest(value: unknown): RequestRow | null {
  if (!isRecord(value)) return null;
  const id = requestId(value._id);
  if (!id || typeof value.requestNumber !== "string" || !value.requestNumber.trim() || typeof value.customerName !== "string" || !value.customerName.trim() || !parseDate(value.createdAt) || !parseDate(value.preferredPickupDate) || !Array.isArray(value.wasteCategories) || typeof value.estimatedCollectionFee !== "number" || !Number.isFinite(value.estimatedCollectionFee) || value.estimatedCollectionFee < 0 || typeof value.status !== "string" || !REQUEST_DISPLAY_STATUSES.includes(value.status as RequestStatus) || typeof value.paymentStatus !== "string" || !PAYMENT_STATUSES.includes(value.paymentStatus as PaymentStatus)) return null;
  const categories: RequestRow["categories"] = [];
  for (const category of value.wasteCategories) {
    if (!isRecord(category) || typeof category.estimatedWeightKg !== "number" || !Number.isFinite(category.estimatedWeightKg) || category.estimatedWeightKg < 0) return null;
    const categoryId = requestId(category.categoryId);
    if (!categoryId) return null;
    categories.push({ categoryId, estimatedWeightKg: category.estimatedWeightKg });
  }
  return { id, requestNumber: value.requestNumber, customerName: value.customerName, createdAt: value.createdAt, preferredPickupDate: value.preferredPickupDate, categories, estimatedCollectionFee: value.estimatedCollectionFee, status: value.status as RequestStatus, paymentStatus: value.paymentStatus as PaymentStatus };
}
function parseResponse(value: unknown): { requests: RequestRow[]; pagination: Pagination } | null {
  if (!isRecord(value) || value.success !== true || !Array.isArray(value.data)) return null;
  const pagination = parsePagination(value.pagination);
  if (!pagination) return null;
  const requests: RequestRow[] = [];
  for (const row of value.data) { const parsed = parseRequest(row); if (!parsed) return null; requests.push(parsed); }
  return { requests, pagination };
}

function RequestSkeleton() {
  return <div aria-label="Loading requests" className="grid gap-3"><div className="hidden md:block"><Skeleton className="h-72 w-full" /></div>{Array.from({ length: 4 }, (_, index) => <Card key={index} className="md:hidden"><CardContent className="grid gap-3"><Skeleton className="h-4 w-36" /><Skeleton className="h-4 w-52" /><Skeleton className="h-8 w-full" /></CardContent></Card>)}</div>;
}

export function AdminRequestsList() {
  const router = useRouter();
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | RequestStatus>("");
  const [paymentStatus, setPaymentStatus] = useState<"" | PaymentStatus>("");
  const [sortBy, setSortBy] = useState<RequestSort>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryNames, setCategoryNames] = useState<Record<string, string>>({});
  const queryRef = useRef("");
  const sequenceRef = useRef(0);
  const expiredRef = useRef(false);

  const expireSession = useCallback(() => {
    if (expiredRef.current) return;
    expiredRef.current = true;
    clearAuthToken();
    router.replace("/login");
  }, [router]);

  const queryString = (() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (status) params.set("status", status);
    if (paymentStatus) params.set("paymentStatus", paymentStatus);
    params.set("page", String(page)); params.set("limit", String(PAGE_SIZE));
    params.set("sortBy", sortBy); params.set("sortOrder", sortOrder);
    return params.toString();
  })();

  const loadRequests = useCallback(async (query: string, sequence: number) => {
    let movingToValidPage = false;
    setLoading(true); setError(null);
    const token = getAuthToken();
    if (!token) { expireSession(); return; }
    try {
      const parsed = parseResponse(await apiFetch<unknown>(`/api/collection-requests?${query}`, { token }));
      if (sequence !== sequenceRef.current) return;
      if (!parsed) { setError("We received an unexpected response from NUVYRA. Please try again."); return; }
      const requestedPage = Number(new URLSearchParams(query).get("page") ?? "1");
      if (parsed.pagination.total > 0 && requestedPage > parsed.pagination.totalPages) {
        movingToValidPage = true;
        setPage(Math.max(1, parsed.pagination.totalPages));
        return;
      }
      setRows(parsed.requests); setPagination(parsed.pagination);
    } catch (cause) {
      if (sequence !== sequenceRef.current) return;
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; }
      setError(cause instanceof Error ? cause.message : "Requests could not be loaded.");
    } finally { if (sequence === sequenceRef.current && !movingToValidPage) setLoading(false); }
  }, [expireSession]);

  useEffect(() => {
    let active = true;
    void apiFetch<unknown>("/api/categories/active").then((response) => {
      if (!active || !isRecord(response) || response.success !== true || !Array.isArray(response.data)) return;
      const names: Record<string, string> = {};
      for (const item of response.data) if (isRecord(item) && typeof item._id === "string" && typeof item.name === "string" && item.name.trim()) names[item._id] = item.name;
      setCategoryNames(names);
    }).catch(() => { /* Category IDs remain available as honest fallbacks. */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      queryRef.current = queryString;
      const sequence = ++sequenceRef.current;
      void loadRequests(queryString, sequence);
    });
    return () => { active = false; sequenceRef.current += 1; };
  }, [loadRequests, queryString]);

  function submitSearch(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }
  function resetFilters() { setSearchInput(""); setSearch(""); setStatus(""); setPaymentStatus(""); setSortBy("createdAt"); setSortOrder("desc"); setPage(1); }
  function formatCategories(categories: RequestRow["categories"]) {
    if (categories.length === 0) return "No categories listed";
    return categories.map((category) => `${categoryNames[category.categoryId] ?? `Category ${category.categoryId}`} (${numberFormat.format(category.estimatedWeightKg)} kg est.)`).join(", ");
  }
  function paginationFooter() {
    if (!pagination || pagination.total === 0) return null;
    const start = (page - 1) * pagination.limit + 1;
    const end = Math.min(page * pagination.limit, pagination.total);
    return <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">Showing {start}-{end} of {pagination.total} requests</p><div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button><span className="text-sm text-muted-foreground">Page {page} of {Math.max(1, pagination.totalPages)}</span><Button type="button" variant="outline" size="sm" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((current) => current + 1)}>Next</Button></div></div>;
  }

  return <section aria-busy={loading} className="grid gap-5">
    <div><h2 className="text-xl font-semibold">Manage Requests</h2><p className="mt-1 text-sm text-muted-foreground">Review collection requests and their current workflow status.</p></div>
    <div className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-2 xl:grid-cols-[minmax(16rem,1fr)_repeat(4,minmax(9rem,0.6fr))]">
      <form role="search" onSubmit={submitSearch} className="grid gap-2"><label htmlFor="admin-request-search" className="text-sm font-medium">Request number or customer</label><div className="flex gap-2"><Input id="admin-request-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} maxLength={100} placeholder="Search requests" className="min-w-0" /><Button type="submit" variant="outline">Search</Button></div></form>
      <div className="grid gap-2"><label htmlFor="admin-request-status" className="text-sm font-medium">Request status</label><select id="admin-request-status" className={selectClass} value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as "" | RequestStatus); }}><option value="">All statuses</option>{REQUEST_FILTER_STATUSES.map((value) => <option key={value} value={value}>{formatStatus(value)}</option>)}</select></div>
      <div className="grid gap-2"><label htmlFor="admin-payment-status" className="text-sm font-medium">Payment status</label><select id="admin-payment-status" className={selectClass} value={paymentStatus} onChange={(event) => { setPage(1); setPaymentStatus(event.target.value as "" | PaymentStatus); }}><option value="">All payment statuses</option>{PAYMENT_STATUSES.map((value) => <option key={value} value={value}>{formatStatus(value)}</option>)}</select></div>
      <div className="grid gap-2"><label htmlFor="admin-request-sort" className="text-sm font-medium">Sort by</label><select id="admin-request-sort" className={selectClass} value={sortBy} onChange={(event) => { setPage(1); setSortBy(event.target.value as RequestSort); }}>{SORT_FIELDS.map((value) => <option key={value} value={value}>{formatStatus(value)}</option>)}</select></div>
      <div className="grid gap-2"><label htmlFor="admin-request-order" className="text-sm font-medium">Order</label><select id="admin-request-order" className={selectClass} value={sortOrder} onChange={(event) => { setPage(1); setSortOrder(event.target.value as "asc" | "desc"); }}><option value="desc">Descending</option><option value="asc">Ascending</option></select></div>
    </div>

    {loading ? <RequestSkeleton /> : null}
    {!loading && error ? <div role="alert" className="grid gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5"><h3 className="font-semibold">Requests unavailable</h3><p className="text-sm text-muted-foreground">{error}</p><Button type="button" variant="outline" className="justify-self-start" onClick={() => { const sequence = ++sequenceRef.current; void loadRequests(queryRef.current, sequence); }}>Try again</Button></div> : null}
    {!loading && !error && rows.length === 0 ? <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center"><h3 className="font-semibold">{search || status || paymentStatus ? "No requests match these filters" : "No collection requests"}</h3><p className="text-sm text-muted-foreground">{search || status || paymentStatus ? "Adjust or clear the filters to see other requests." : "Requests will appear here when they are submitted."}</p>{search || status || paymentStatus ? <Button type="button" variant="outline" onClick={resetFilters}>Clear filters</Button> : null}</div> : null}

    {!loading && !error && rows.length > 0 ? <>
      <div className="hidden overflow-x-auto rounded-xl border border-border md:block"><table className="w-full min-w-[68rem] border-collapse text-left text-sm"><caption className="sr-only">Collection request results</caption><thead><tr className="border-b border-border bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground"><th scope="col" className="px-4 py-3">Request</th><th scope="col" className="px-4 py-3">Customer</th><th scope="col" className="px-4 py-3">Created / preferred pickup</th><th scope="col" className="px-4 py-3">Categories and estimated weight</th><th scope="col" className="px-4 py-3">Estimated fee</th><th scope="col" className="px-4 py-3">Request status</th><th scope="col" className="px-4 py-3">Payment</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-b border-border align-top last:border-0 hover:bg-muted/40"><td className="px-4 py-3 font-mono text-xs font-semibold"><Link className="underline-offset-4 hover:underline" href={`/admin/requests/${row.id}`}>{row.requestNumber}</Link></td><td className="px-4 py-3 font-medium">{row.customerName}</td><td className="px-4 py-3 whitespace-nowrap"><p>{timestampFormat.format(new Date(row.createdAt))}</p><p className="mt-1 text-xs text-muted-foreground">Pickup: {dateOnlyFormat.format(new Date(row.preferredPickupDate))}</p></td><td className="max-w-72 px-4 py-3 text-xs">{formatCategories(row.categories)}</td><td className="px-4 py-3 whitespace-nowrap">{formatCurrency(row.estimatedCollectionFee)}</td><td className="px-4 py-3"><Badge variant={statusVariant(row.status)}>{formatStatus(row.status)}</Badge></td><td className="px-4 py-3"><Badge variant={row.paymentStatus === "PAID" ? "default" : "outline"}>{row.paymentStatus}</Badge></td></tr>)}</tbody></table></div>
      <ul className="grid gap-3 md:hidden">{rows.map((row) => <li key={row.id}><Card><CardContent className="grid gap-3"><div className="flex flex-wrap items-start justify-between gap-2"><Link className="font-mono text-xs font-semibold underline-offset-4 hover:underline" href={`/admin/requests/${row.id}`}>{row.requestNumber}</Link><div className="flex flex-wrap gap-2"><Badge variant={statusVariant(row.status)}>{formatStatus(row.status)}</Badge><Badge variant={row.paymentStatus === "PAID" ? "default" : "outline"}>{row.paymentStatus}</Badge></div></div><p className="font-medium">{row.customerName}</p><div className="grid gap-1 text-sm"><p>Created: {timestampFormat.format(new Date(row.createdAt))}</p><p>Preferred pickup: {dateOnlyFormat.format(new Date(row.preferredPickupDate))}</p><p>Estimated fee: {formatCurrency(row.estimatedCollectionFee)}</p></div><p className="text-xs text-muted-foreground">{formatCategories(row.categories)}</p><Link className="text-sm font-medium underline underline-offset-4" href={`/admin/requests/${row.id}`}>View request details</Link></CardContent></Card></li>)}</ul>
      {paginationFooter()}
    </> : null}
  </section>;
}
