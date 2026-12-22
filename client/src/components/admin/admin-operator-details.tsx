"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

type Operator = { id: string; name: string; email: string; phoneNumber: string | null; role: "operator"; isActive: boolean; createdAt: string; updatedAt: string };
type Pagination = { page: number; limit: number; total: number; totalPages: number };
type RequestStatus = "REQUESTED" | "APPROVED" | "SCHEDULED" | "COLLECTED" | "REJECTED" | "AWAITING_PAYMENT" | "PAID" | "COMPLETED" | "CANCELLED";
type RequestFilterStatus = Exclude<RequestStatus, "CANCELLED">;
type RequestSort = "createdAt" | "preferredPickupDate" | "confirmedPickupDate" | "collectionDate" | "status" | "requestNumber";
type AssignedRequest = { id: string; requestNumber: string; status: RequestStatus; city: string; createdAt: string; preferredPickupDate: string; confirmedPickupDate?: string; collectionDate?: string; estimatedWasteKg: number; collectedWeightKg: number; recyclableWeightKg: number };
type Statistics = { totalAssignedRequests: number; scheduledPickups: number; collectedRequests: number; completedRequests: number; collectedWeightKg: number; recyclableWeightKg: number; nonRecyclableWeightKg: number };
type OperatorDetails = Operator & { statistics: Statistics; assignedRequests: AssignedRequest[]; pagination: Pagination };
type FormState = { fullName: string; phoneNumber: string };
type Action = "deactivate" | "delete" | null;

const STATUSES: RequestFilterStatus[] = ["REQUESTED", "APPROVED", "SCHEDULED", "COLLECTED", "REJECTED", "AWAITING_PAYMENT", "PAID", "COMPLETED"];
const RESPONSE_STATUSES: RequestStatus[] = [...STATUSES, "CANCELLED"];
const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const dateFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const numberFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(Date.parse(value)); }
function finiteNonnegative(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value) && value >= 0; }
function parsePagination(value: unknown): Pagination | null {
  if (!isRecord(value)) return null;
  const { page, limit, total, totalPages } = value;
  if (typeof page !== "number" || !Number.isInteger(page) || page < 1 || typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || typeof total !== "number" || !Number.isInteger(total) || total < 0 || typeof totalPages !== "number" || !Number.isInteger(totalPages) || totalPages !== Math.ceil(total / limit)) return null;
  return { page, limit, total, totalPages };
}
function parseOperator(value: unknown): Operator | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id || typeof value.name !== "string" || typeof value.email !== "string" || (value.phoneNumber !== null && value.phoneNumber !== undefined && typeof value.phoneNumber !== "string") || value.role !== "operator" || typeof value.isActive !== "boolean" || !isDate(value.createdAt) || !isDate(value.updatedAt)) return null;
  return { id: value.id, name: value.name, email: value.email, phoneNumber: typeof value.phoneNumber === "string" ? value.phoneNumber : null, role: "operator", isActive: value.isActive, createdAt: value.createdAt, updatedAt: value.updatedAt };
}
function parseAssignedRequest(value: unknown): AssignedRequest | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id || typeof value.requestNumber !== "string" || typeof value.status !== "string" || !RESPONSE_STATUSES.includes(value.status as RequestStatus) || typeof value.city !== "string" || !isDate(value.createdAt) || !isDate(value.preferredPickupDate) || !finiteNonnegative(value.estimatedWasteKg) || !finiteNonnegative(value.collectedWeightKg) || !finiteNonnegative(value.recyclableWeightKg)) return null;
  for (const field of ["confirmedPickupDate", "collectionDate"] as const) if (value[field] !== undefined && value[field] !== null && !isDate(value[field])) return null;
  return { id: value.id, requestNumber: value.requestNumber, status: value.status as RequestStatus, city: value.city, createdAt: value.createdAt, preferredPickupDate: value.preferredPickupDate, ...(isDate(value.confirmedPickupDate) ? { confirmedPickupDate: value.confirmedPickupDate } : {}), ...(isDate(value.collectionDate) ? { collectionDate: value.collectionDate } : {}), estimatedWasteKg: value.estimatedWasteKg, collectedWeightKg: value.collectedWeightKg, recyclableWeightKg: value.recyclableWeightKg };
}
function parseDetails(value: unknown): OperatorDetails | null {
  if (!isRecord(value) || value.success !== true || !isRecord(value.data)) return null;
  const raw = value.data;
  const operator = parseOperator(raw);
  if (!operator || !isRecord(raw.statistics) || !Array.isArray(raw.assignedRequests)) return null;
  const stats = raw.statistics;
  const statisticKeys = ["totalAssignedRequests", "scheduledPickups", "collectedRequests", "completedRequests"] as const;
  for (const key of statisticKeys) if (typeof stats[key] !== "number" || !Number.isInteger(stats[key]) || stats[key] < 0) return null;
  const weightKeys = ["collectedWeightKg", "recyclableWeightKg", "nonRecyclableWeightKg"] as const;
  for (const key of weightKeys) if (!finiteNonnegative(stats[key])) return null;
  const pagination = parsePagination(raw.pagination);
  if (!pagination) return null;
  const assignedRequests: AssignedRequest[] = [];
  for (const row of raw.assignedRequests) { const parsed = parseAssignedRequest(row); if (!parsed) return null; assignedRequests.push(parsed); }
  return { ...operator, statistics: { totalAssignedRequests: stats.totalAssignedRequests as number, scheduledPickups: stats.scheduledPickups as number, collectedRequests: stats.collectedRequests as number, completedRequests: stats.completedRequests as number, collectedWeightKg: stats.collectedWeightKg as number, recyclableWeightKg: stats.recyclableWeightKg as number, nonRecyclableWeightKg: stats.nonRecyclableWeightKg as number }, assignedRequests, pagination };
}
function statusLabel(status: string) { return status.split("_").map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(" "); }
function displayDate(value?: string) { return value ? dateFormat.format(new Date(value)) : "Not recorded"; }
function errorMessage(error: unknown, fallback: string) { return error instanceof Error && error.message ? error.message : fallback; }

export function AdminOperatorDetails({ operatorId }: { operatorId: string }) {
  const router = useRouter();
  const [details, setDetails] = useState<OperatorDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | RequestFilterStatus>("");
  const [sortBy, setSortBy] = useState<RequestSort>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [editOpen, setEditOpen] = useState(false);
  const [action, setAction] = useState<Action>(null);
  const [form, setForm] = useState<FormState>({ fullName: "", phoneNumber: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [mutation, setMutation] = useState(false);
  const sequenceRef = useRef(0);
  const mutationRef = useRef(false);
  const expiredRef = useRef(false);
  const expireSession = useCallback(() => { if (expiredRef.current) return; expiredRef.current = true; clearAuthToken(); router.replace("/login"); }, [router]);
  const query = (() => { const params = new URLSearchParams(); if (search) params.set("search", search); if (status) params.set("status", status); params.set("page", String(page)); params.set("limit", "20"); params.set("sortBy", sortBy); params.set("sortOrder", sortOrder); return params.toString(); })();

  const loadDetails = useCallback(async (queryString: string, sequence: number, showLoading = true): Promise<OperatorDetails | null> => {
    let movingPage = false;
    if (showLoading) { setLoading(true); setError(null); setNotFound(false); }
    const token = getAuthToken(); if (!token) { expireSession(); return null; }
    try {
      const parsed = parseDetails(await apiFetch<unknown>(`/api/operators/${encodeURIComponent(operatorId)}?${queryString}`, { token }));
      if (sequence !== sequenceRef.current) return null;
      if (!parsed) { setError("The Operator response was not in the expected format."); return null; }
      const requestedPage = Number(new URLSearchParams(queryString).get("page") ?? 1);
      if (parsed.pagination.total > 0 && requestedPage > parsed.pagination.totalPages) { movingPage = true; setPage(Math.max(1, parsed.pagination.totalPages)); return null; }
      setDetails(parsed); setError(null); setNotFound(false); return parsed;
    } catch (cause) {
      if (sequence !== sequenceRef.current) return null;
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return null; }
      if (cause instanceof ApiError && cause.status === 404) { setNotFound(true); setError(null); }
      else setError(cause instanceof ApiError && cause.status === 400 ? "This Operator link or filter is invalid." : errorMessage(cause, "Operator details could not be loaded."));
      return null;
    } finally { if (sequence === sequenceRef.current && showLoading && !movingPage) setLoading(false); }
  }, [expireSession, operatorId]);

  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) { const sequence = ++sequenceRef.current; void loadDetails(query, sequence); } }); return () => { active = false; sequenceRef.current += 1; }; }, [loadDetails, query]);
  const refresh = useCallback(async () => { const sequence = ++sequenceRef.current; return loadDetails(query, sequence, false); }, [loadDetails, query]);

  function openEdit() { if (!details) return; setForm({ fullName: details.name, phoneNumber: details.phoneNumber ?? "" }); setFormError(null); setEditOpen(true); }
  function validEdit() { const name = form.fullName.trim(); const phone = form.phoneNumber.trim(); if (name.length < 2 || name.length > 100) return "Name must be between 2 and 100 characters."; if (phone.length < 7 || phone.length > 25 || !/^\+?[0-9\s()-]+$/.test(phone) || phone.replace(/\D/g, "").length < 7 || phone.replace(/\D/g, "").length > 15) return "Enter a valid phone number (7–15 digits)."; return null; }
  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!details || mutationRef.current) return;
    const message = validEdit(); if (message) { setFormError(message); return; }
    const token = getAuthToken(); if (!token) { expireSession(); return; }
    mutationRef.current = true; setMutation(true); setFormError(null);
    try {
      await apiFetch<unknown>(`/api/operators/${encodeURIComponent(operatorId)}`, { method: "PATCH", token, body: { fullName: form.fullName.trim(), phoneNumber: form.phoneNumber.trim() } });
      const refreshed = await refresh();
      if (!refreshed) { setFormError("The update was submitted, but current Operator details could not be confirmed. Retry loading before taking another action."); return; }
      setEditOpen(false); toast.success("Operator updated", { description: "The profile was reloaded from the server." });
    } catch (cause) { if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; } setFormError(cause instanceof ApiError && cause.status === 404 ? "This Operator no longer exists." : cause instanceof ApiError && cause.status === 400 ? cause.message : "The Operator could not be updated. Try again."); }
    finally { mutationRef.current = false; setMutation(false); }
  }

  async function runAction(kind: Exclude<Action, null>) {
    if (!details || mutationRef.current) return;
    const token = getAuthToken(); if (!token) { expireSession(); return; }
    mutationRef.current = true; setMutation(true);
    try {
      if (kind === "deactivate") {
        await apiFetch<unknown>(`/api/operators/${encodeURIComponent(operatorId)}/deactivate`, { method: "PATCH", token });
        const refreshed = await refresh(); if (!refreshed || refreshed.isActive) { toast.error("Deactivation not confirmed", { description: "The latest Operator status could not confirm the change." }); return; }
        toast.success("Operator deactivated", { description: "Existing assignments are preserved. This does not revoke existing sessions." });
      } else {
        const response = await apiFetch<unknown>(`/api/operators/${encodeURIComponent(operatorId)}`, { method: "DELETE", token });
        if (!isRecord(response) || response.success !== true || !isRecord(response.data) || (response.data.action !== "deleted" && response.data.action !== "deactivated")) throw new Error("The delete response did not include a valid action.");
        if (response.data.action === "deleted") { toast.success("Operator permanently deleted", { description: "The unused account was removed." }); router.replace("/admin/operators"); return; }
        const refreshed = await refresh(); if (!refreshed || refreshed.isActive) { toast.error("Deactivation not confirmed", { description: "Assigned requests were preserved, but the current Operator state could not be confirmed." }); return; }
        toast.success("Operator deactivated", { description: "Assigned requests exist, so the account and request history were preserved." });
      }
      setAction(null);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; }
      toast.error(kind === "delete" ? "Operator action failed" : "Deactivation failed", { description: cause instanceof ApiError && cause.status === 404 ? "This Operator no longer exists." : cause instanceof ApiError && cause.status === 403 ? "Your account is not allowed to make this change." : cause instanceof ApiError && cause.status >= 500 ? "The server could not complete the action. Try again." : "The action could not be completed. Check your connection and try again." });
    } finally { mutationRef.current = false; setMutation(false); }
  }

  async function activateOperator() {
    if (mutationRef.current) return;
    const token = getAuthToken(); if (!token) { expireSession(); return; }
    mutationRef.current = true; setMutation(true);
    try {
      await apiFetch<unknown>(`/api/operators/${encodeURIComponent(operatorId)}/activate`, { method: "PATCH", token });
      const refreshed = await refresh();
      if (refreshed?.isActive) toast.success("Operator activated", { description: "The profile was reloaded from the server." });
      else toast.error("Activation not confirmed", { description: "The latest Operator status could not confirm the change." });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; }
      toast.error("Activation failed", { description: cause instanceof ApiError && cause.status === 404 ? "This Operator no longer exists." : cause instanceof ApiError && cause.status === 403 ? "Your account is not allowed to activate this Operator." : "The Operator could not be activated. Try again." });
    } finally { mutationRef.current = false; setMutation(false); }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }
  const pageControls = details && details.pagination.total > 0 ? <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * details.pagination.limit + 1}–{Math.min(page * details.pagination.limit, details.pagination.total)} of {details.pagination.total} requests</p><div className="flex items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</Button><span className="text-sm text-muted-foreground">Page {page} of {details.pagination.totalPages}</span><Button type="button" size="sm" variant="outline" disabled={page >= details.pagination.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div> : null;

  if (loading && !details) return <section aria-label="Loading Operator details" className="grid gap-4"><Skeleton className="h-8 w-56" /><Skeleton className="h-32 w-full" /><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 7 }, (_, index) => <Skeleton key={index} className="h-24 w-full" />)}</div><Skeleton className="h-64 w-full" /></section>;
  if (notFound) return <section role="status" className="grid gap-3 rounded-xl border border-border bg-card p-6"><h2 className="font-semibold">Operator not found</h2><p className="text-sm text-muted-foreground">This Operator may have been deleted or the link is invalid.</p><Button asChild variant="outline" className="justify-self-start"><Link href="/admin/operators">Back to Manage Operators</Link></Button></section>;
  if (error || !details) return <section role="alert" className="grid gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-6"><h2 className="font-semibold">Operator details unavailable</h2><p className="text-sm text-muted-foreground">{error ?? "The Operator could not be loaded."}</p><div className="flex gap-2"><Button type="button" onClick={() => { const sequence = ++sequenceRef.current; void loadDetails(query, sequence); }}>Try again</Button><Button asChild variant="outline"><Link href="/admin/operators">Back to Manage Operators</Link></Button></div></section>;
  const stats = details.statistics;

  return <section className="grid gap-5" aria-busy={loading || mutation}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><Link href="/admin/operators" className="text-sm text-muted-foreground underline underline-offset-4">Back to Manage Operators</Link><h2 className="mt-2 text-xl font-semibold">{details.name}</h2><p className="text-sm text-muted-foreground">{details.email}</p><p className="text-sm text-muted-foreground">{details.phoneNumber || "Phone not available"}</p><div className="mt-2 flex flex-wrap gap-2"><Badge variant={details.isActive ? "default" : "secondary"}>{details.isActive ? "Active" : "Inactive"}</Badge><Badge variant="outline">Operator</Badge></div></div><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={mutation} onClick={openEdit}>Edit profile</Button>{details.isActive ? <Button type="button" variant="outline" disabled={mutation} onClick={() => setAction("deactivate")}>Deactivate</Button> : <Button type="button" variant="outline" disabled={mutation} onClick={() => void activateOperator()}>Activate</Button>}<Button type="button" variant="destructive" disabled={mutation} onClick={() => setAction("delete")}>Delete</Button></div></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{([["Total assigned requests", stats.totalAssignedRequests], ["Scheduled pickups", stats.scheduledPickups], ["Collected requests", stats.collectedRequests], ["Completed requests", stats.completedRequests], ["Actual collected waste", `${numberFormat.format(stats.collectedWeightKg)} kg`], ["Recyclable waste", `${numberFormat.format(stats.recyclableWeightKg)} kg`], ["Non-recyclable waste", `${numberFormat.format(stats.nonRecyclableWeightKg)} kg`]] as const).map(([label, value]) => <Card key={label}><CardHeader className="pb-2"><CardDescription>{label}</CardDescription></CardHeader><CardContent><p className="text-2xl font-semibold">{typeof value === "number" ? numberFormat.format(value) : value}</p></CardContent></Card>)}</div>
    <Card><CardHeader><CardTitle>Assigned request summaries</CardTitle><CardDescription>Summaries contain request dates, city, status and aggregate weights. Customer and per-category details are not returned by this endpoint.</CardDescription></CardHeader><CardContent className="grid gap-4"><div className="grid gap-3 md:grid-cols-3"><form role="search" className="grid gap-2 md:col-span-1" onSubmit={submitSearch}><label htmlFor="operator-request-search" className="text-sm font-medium">Search request number</label><div className="flex gap-2"><Input id="operator-request-search" value={searchInput} maxLength={100} onChange={(event) => setSearchInput(event.target.value)} placeholder="Request number" /><Button type="submit" variant="outline">Search</Button></div></form><div className="grid gap-2"><label htmlFor="operator-request-status" className="text-sm font-medium">Request status</label><select id="operator-request-status" className={inputClass} value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as "" | RequestFilterStatus); }}><option value="">All statuses</option>{STATUSES.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></div><div className="grid gap-2"><label htmlFor="operator-request-sort" className="text-sm font-medium">Sort by</label><select id="operator-request-sort" className={inputClass} value={sortBy} onChange={(event) => { setPage(1); setSortBy(event.target.value as RequestSort); }}><option value="createdAt">Created date</option><option value="preferredPickupDate">Preferred pickup</option><option value="confirmedPickupDate">Confirmed pickup</option><option value="collectionDate">Collection date</option><option value="status">Status</option><option value="requestNumber">Request number</option></select><select aria-label="Sort order" className={inputClass} value={sortOrder} onChange={(event) => { setPage(1); setSortOrder(event.target.value as "asc" | "desc"); }}><option value="desc">Descending</option><option value="asc">Ascending</option></select></div></div>
      {loading ? <Skeleton aria-label="Loading assigned requests" className="h-52 w-full" /> : details.assignedRequests.length === 0 ? <div className="rounded-lg border border-dashed border-border p-8 text-center"><h3 className="font-medium">No assigned requests match</h3><p className="mt-1 text-sm text-muted-foreground">This page has no requests for the current search and status filters.</p></div> : <><div className="hidden overflow-x-auto rounded-xl border border-border md:block"><table className="w-full min-w-[58rem] text-left text-sm"><caption className="sr-only">Assigned request summaries for {details.name}</caption><thead><tr className="border-b border-border bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground"><th scope="col" className="px-3 py-3">Request</th><th scope="col" className="px-3 py-3">Status</th><th scope="col" className="px-3 py-3">City</th><th scope="col" className="px-3 py-3">Preferred / confirmed / collection dates</th><th scope="col" className="px-3 py-3">Estimated weight</th><th scope="col" className="px-3 py-3">Actual collected</th><th scope="col" className="px-3 py-3">Recyclable</th></tr></thead><tbody>{details.assignedRequests.map((request) => <tr key={request.id} className="border-b border-border last:border-0"><td className="px-3 py-3"><Link href={`/admin/requests/${request.id}`} className="font-mono underline underline-offset-4">{request.requestNumber}</Link></td><td className="px-3 py-3"><Badge variant={request.status === "CANCELLED" ? "destructive" : "outline"}>{statusLabel(request.status)}</Badge></td><td className="px-3 py-3">{request.city}</td><td className="px-3 py-3">Preferred: {displayDate(request.preferredPickupDate)}<br />Confirmed: {displayDate(request.confirmedPickupDate)}<br />Collection: {displayDate(request.collectionDate)}</td><td className="px-3 py-3">{numberFormat.format(request.estimatedWasteKg)} kg (estimated)</td><td className="px-3 py-3">{numberFormat.format(request.collectedWeightKg)} kg</td><td className="px-3 py-3">{numberFormat.format(request.recyclableWeightKg)} kg</td></tr>)}</tbody></table></div><ul className="grid gap-3 md:hidden">{details.assignedRequests.map((request) => <li key={request.id}><Card><CardContent className="grid gap-2"><div className="flex justify-between gap-2"><Link href={`/admin/requests/${request.id}`} className="font-mono text-sm font-medium underline">{request.requestNumber}</Link><Badge variant={request.status === "CANCELLED" ? "destructive" : "outline"}>{statusLabel(request.status)}</Badge></div><p className="text-sm">City: {request.city}</p><p className="text-sm">Preferred pickup: {displayDate(request.preferredPickupDate)}</p><p className="text-sm">Confirmed pickup: {displayDate(request.confirmedPickupDate)}</p><p className="text-sm">Collection: {displayDate(request.collectionDate)}</p><p className="text-sm">Estimated: {numberFormat.format(request.estimatedWasteKg)} kg</p><p className="text-sm">Actual collected: {numberFormat.format(request.collectedWeightKg)} kg</p><p className="text-sm">Recyclable: {numberFormat.format(request.recyclableWeightKg)} kg</p></CardContent></Card></li>)}</ul>{pageControls}</>}
    </CardContent></Card>

    <Dialog.Root open={editOpen} onOpenChange={(open) => { if (!open && !mutation) setEditOpen(false); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="operator-edit-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">Edit Operator</Dialog.Title><Dialog.Description id="operator-edit-description" className="text-sm text-muted-foreground">Update name and phone. Email cannot be changed.</Dialog.Description><form className="grid gap-4" onSubmit={submitEdit}><div className="grid gap-2"><label htmlFor="edit-operator-name" className="text-sm font-medium">Full name</label><Input id="edit-operator-name" required minLength={2} maxLength={100} autoComplete="name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></div><div className="grid gap-2"><label htmlFor="edit-operator-phone" className="text-sm font-medium">Phone number</label><Input id="edit-operator-phone" required type="tel" autoComplete="tel" value={form.phoneNumber} onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })} /></div>{formError ? <p role="alert" className="text-sm text-destructive">{formError}</p> : null}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={mutation} onClick={() => setEditOpen(false)}>Cancel</Button><Button type="submit" disabled={mutation}>{mutation ? "Saving..." : "Save changes"}</Button></div></form></Dialog.Content></Dialog.Portal></Dialog.Root>
    <Dialog.Root open={action !== null} onOpenChange={(open) => { if (!open && !mutation) setAction(null); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="operator-detail-action-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">{action === "delete" ? "Delete Operator" : "Deactivate Operator"}</Dialog.Title><Dialog.Description id="operator-detail-action-description" className="text-sm text-muted-foreground">{action === "delete" ? "Operators with assigned requests are retained and deactivated. Unused Operators are permanently deleted." : "Existing assignments are preserved. Deactivation does not revoke existing sessions."}</Dialog.Description><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={mutation} onClick={() => setAction(null)}>Cancel</Button><Button type="button" variant="destructive" disabled={mutation} onClick={() => action && void runAction(action)}>{mutation ? "Working..." : action === "delete" ? "Confirm delete" : "Confirm deactivation"}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
  </section>;
}
