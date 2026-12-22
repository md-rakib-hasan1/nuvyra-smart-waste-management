"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

type Area = { id: string; name: string; city: string; description: string; isActive: boolean; createdAt: string; updatedAt: string };
type Pagination = { page: number; limit: number; total: number; totalPages: number };
type SortBy = "name" | "city" | "createdAt" | "updatedAt";
type FormState = { name: string; city: string; description: string };
type PendingAction = { kind: "deactivate" | "delete"; area: Area } | null;
type LoadResult = { ok: true; areas: Area[]; pagination: Pagination } | { ok: false; reason: "failed" | "stale" | "adjusted" | "unauthorized" };

const PAGE_SIZE = 20;
const SORT_FIELDS: SortBy[] = ["name", "city", "createdAt", "updatedAt"];
const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const dateFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric" });
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(Date.parse(value)); }
function parseArea(value: unknown): Area | null {
  if (!isRecord(value) || typeof value._id !== "string" || !value._id || typeof value.name !== "string" || typeof value.city !== "string" || typeof value.description !== "string" || typeof value.isActive !== "boolean" || !isDate(value.createdAt) || !isDate(value.updatedAt)) return null;
  return { id: value._id, name: value.name, city: value.city, description: value.description, isActive: value.isActive, createdAt: value.createdAt, updatedAt: value.updatedAt };
}
function parsePagination(value: unknown): Pagination | null {
  if (!isRecord(value)) return null;
  const { page, limit, total, totalPages } = value;
  if (![page, limit, total, totalPages].every((n) => typeof n === "number" && Number.isInteger(n)) || (page as number) < 1 || (limit as number) < 1 || (total as number) < 0 || (totalPages as number) !== Math.ceil((total as number) / (limit as number))) return null;
  return { page: page as number, limit: limit as number, total: total as number, totalPages: totalPages as number };
}
function parseList(value: unknown): { areas: Area[]; pagination: Pagination } | null {
  if (!isRecord(value) || value.success !== true || !Array.isArray(value.data)) return null;
  const pagination = parsePagination(value.pagination); if (!pagination) return null;
  const areas: Area[] = []; for (const row of value.data) { const area = parseArea(row); if (!area) return null; areas.push(area); }
  return { areas, pagination };
}
function parseSingle(value: unknown): Area | null { return isRecord(value) && value.success === true ? parseArea(value.data) : null; }
function acceptedResponseError(error: unknown) { return error instanceof ApiError && error.status >= 200 && error.status < 300; }
function safeDate(value: string) { return dateFormat.format(new Date(value)); }
function validateForm(form: FormState): string | null {
  if (form.name.trim().length < 1 || form.name.trim().length > 100) return "Name must be 1 to 100 characters.";
  if (form.city.trim().length < 1 || form.city.trim().length > 100) return "City must be 1 to 100 characters.";
  if (form.description.trim().length > 500) return "Description must be 500 characters or fewer.";
  return null;
}

export function AdminAreasList() {
  const router = useRouter();
  const [areas, setAreas] = useState<Area[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");
  const [sortBy, setSortBy] = useState<SortBy>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<FormState>({ name: "", city: "", description: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [mutation, setMutation] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const sequenceRef = useRef(0);
  const mutationRef = useRef(false);
  const expiredRef = useRef(false);
  const query = (() => { const p = new URLSearchParams(); if (search) p.set("search", search); if (activeFilter) p.set("isActive", activeFilter); p.set("page", String(page)); p.set("limit", String(PAGE_SIZE)); p.set("sortBy", sortBy); p.set("sortOrder", sortOrder); return p.toString(); })();
  const expire = useCallback(() => { if (expiredRef.current) return; expiredRef.current = true; clearAuthToken(); router.replace("/login"); }, [router]);

  const load = useCallback(async (queryString: string, sequence: number): Promise<LoadResult> => {
    let changingPage = false; setLoading(true); setError(null);
    const token = getAuthToken(); if (!token) { expire(); return { ok: false, reason: "unauthorized" }; }
    try {
      const parsed = parseList(await apiFetch<unknown>(`/api/collection-areas?${queryString}`, { token }));
      if (sequence !== sequenceRef.current) return { ok: false, reason: "stale" };
      if (!parsed) { setError("The collection area response was not in the expected format. Try again."); return { ok: false, reason: "failed" }; }
      const requested = Number(new URLSearchParams(queryString).get("page") ?? 1);
      if (parsed.pagination.total > 0 && requested > parsed.pagination.totalPages) { changingPage = true; setPage(parsed.pagination.totalPages); return { ok: false, reason: "adjusted" }; }
      setAreas(parsed.areas); setPagination(parsed.pagination); return { ok: true, ...parsed };
    } catch (cause) {
      if (sequence !== sequenceRef.current) return { ok: false, reason: "stale" };
      if (cause instanceof ApiError && cause.status === 401) { expire(); return { ok: false, reason: "unauthorized" }; }
      setError(cause instanceof Error ? cause.message : "Collection areas could not be loaded."); return { ok: false, reason: "failed" };
    } finally { if (sequence === sequenceRef.current && !changingPage) setLoading(false); }
  }, [expire]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void load(query, ++sequenceRef.current); }); return () => { active = false; sequenceRef.current += 1; }; }, [load, query]);
  useEffect(() => { const timer = window.setTimeout(() => { setPage(1); setSearch(searchInput.trim()); }, 250); return () => window.clearTimeout(timer); }, [searchInput]);
  const refresh = useCallback(async (q = query) => load(q, ++sequenceRef.current), [load, query]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (mutationRef.current) return;
    const issue = validateForm(form); if (issue) { setFormError(issue); return; }
    const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setMutation(true); setFormError(null); let accepted = false; let created: Area | null = null;
    try {
      try { created = parseSingle(await apiFetch<unknown>("/api/collection-areas", { method: "POST", token, body: { name: form.name.trim(), city: form.city.trim(), description: form.description.trim() } })); accepted = true; }
      catch (cause) { if (acceptedResponseError(cause)) accepted = true; else throw cause; }
      const refreshed = await refresh();
      if (!accepted) return;
      if (!created) { setCreateOpen(false); setForm({ name: "", city: "", description: "" }); setError(refreshed.ok ? "The create request returned success, but its final outcome could not be confirmed. Review the refreshed list." : "The create request returned success, but its outcome could not be confirmed and the list could not be refreshed. Try again."); toast.error("Collection area creation outcome not confirmed"); return; }
      const detail = parseSingle(await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(created.id)}`, { token }));
      if (!detail || detail.name !== form.name.trim() || detail.city !== form.city.trim() || detail.description !== form.description.trim() || !detail.isActive) { setCreateOpen(false); setForm({ name: "", city: "", description: "" }); setError("Collection area creation succeeded, but persisted fields could not be confirmed. Try again."); toast.error("Collection area created; verification incomplete"); return; }
      if (!refreshed.ok) { setCreateOpen(false); setForm({ name: "", city: "", description: "" }); setError("The collection area was created and verified, but the list could not be refreshed. Try again."); toast.error("Collection area created", { description: "The list could not be refreshed." }); return; }
      setCreateOpen(false); setForm({ name: "", city: "", description: "" }); toast.success("Collection area created");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      if (accepted) { const refreshed = await refresh(); setCreateOpen(false); setForm({ name: "", city: "", description: "" }); setError(refreshed.ok ? "The create request returned success, but persisted state could not be confirmed. Review the refreshed list." : "The create request returned success, but verification and list refresh failed. Try again."); toast.error("Collection area creation outcome not confirmed"); }
      else { setFormError(cause instanceof Error ? cause.message : "Collection area could not be created."); toast.error("Collection area creation failed", { description: cause instanceof Error ? cause.message : undefined }); }
    } finally { setMutation(false); mutationRef.current = false; }
  }

  async function activate(area: Area) {
    if (mutationRef.current) return; const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setMutation(true); let accepted = false;
    try {
      let response: unknown;
      try { response = await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(area.id)}/activate`, { method: "PATCH", token }); accepted = true; }
      catch (cause) { if (acceptedResponseError(cause)) accepted = true; else throw cause; }
      const returned = parseSingle(response); if (returned?.id !== area.id || !returned.isActive) throw new Error("The response did not confirm activation.");
      const persisted = parseSingle(await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(area.id)}`, { token }));
      const refreshed = await refresh();
      if (!persisted?.isActive) { setError("The activation request succeeded, but refreshed details did not confirm the active state. Try again."); toast.error("Collection area activation not confirmed"); }
      else if (!refreshed.ok) { setError("The collection area was activated, but the list could not be refreshed. Try again."); toast.error("Collection area activated", { description: "The list could not be refreshed." }); }
      else toast.success("Collection area activated");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      if (accepted) { const refreshed = await refresh(); setError(refreshed.ok ? "The activation request returned success, but persisted state could not be confirmed. Review the refreshed list." : "The activation request returned success, but verification and list refresh failed. Try again."); toast.error("Collection area activation outcome not confirmed"); }
      else toast.error("Collection area activation failed", { description: cause instanceof Error ? cause.message : "Try again." });
    } finally { setMutation(false); mutationRef.current = false; }
  }

  async function runAction(action: Exclude<PendingAction, null>) {
    if (mutationRef.current) return; const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setMutation(true); let accepted = false; let response: unknown; let deleteAction: "deleted" | "deactivated" | null = null;
    try {
      try { response = await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(action.area.id)}${action.kind === "deactivate" ? "/deactivate" : ""}`, { method: action.kind === "delete" ? "DELETE" : "PATCH", token }); accepted = true; }
      catch (cause) { if (acceptedResponseError(cause)) accepted = true; else throw cause; }
      if (action.kind === "delete" && isRecord(response) && response.success === true && isRecord(response.data) && (response.data.action === "deleted" || response.data.action === "deactivated") && parseArea(response.data.area)?.id === action.area.id) deleteAction = response.data.action;
      const returnedArea = parseSingle(response);
      if (action.kind === "deactivate" && returnedArea?.id === action.area.id && !returnedArea.isActive) deleteAction = "deactivated";
      if (!accepted || !deleteAction) {
        if (accepted && action.kind === "delete") { setPendingAction(null); const refreshed = await refresh(); setError(refreshed.ok ? "The DELETE request returned success, but its outcome could not be confirmed. The area may have been deleted or deactivated. Review the refreshed list." : "The DELETE request returned success, but its outcome could not be confirmed. The area may have been deleted or deactivated, and the list could not be refreshed. Try again."); toast.error("Delete outcome not confirmed"); return; }
        throw new Error("The response did not confirm the requested area action.");
      }
      if (action.kind === "delete" && deleteAction === "deleted") {
        try { await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(action.area.id)}`, { token }); setError("The delete response said deleted, but refreshed details still found the area. Try again."); toast.error("Collection area deletion not confirmed"); }
        catch (cause) { if (cause instanceof ApiError && cause.status === 404) { const refreshed = await refresh(); setPendingAction(null); if (!refreshed.ok) { setError("The collection area was deleted, but the list could not be refreshed. Try again."); toast.error("Collection area deleted", { description: "The list could not be refreshed." }); } else toast.success("Collection area permanently deleted"); } else if (cause instanceof ApiError && cause.status === 401) expire(); else throw cause; }
      } else {
        const persisted = parseSingle(await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(action.area.id)}`, { token }));
        const verified = persisted?.isActive === false;
        const refreshed = await refresh(); setPendingAction(null);
        if (!verified) { setError("The collection area action succeeded, but refreshed details did not confirm its inactive state. Try again."); toast.error("Collection area deactivation not confirmed"); }
        else if (!refreshed.ok) { setError("The collection area was deactivated, but the list could not be refreshed. Try again."); toast.error("Collection area deactivated", { description: "The list could not be refreshed." }); }
        else toast.success(action.kind === "delete" ? "Referenced collection area preserved and deactivated" : "Collection area deactivated");
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      if (accepted) { const refreshed = await refresh(); setPendingAction(null); setError(refreshed.ok ? "The action returned success, but the persisted result could not be confirmed. Review the refreshed list." : "The action returned success, but verification and list refresh failed. Try again."); toast.error("Collection area action outcome not confirmed"); }
      else toast.error(action.kind === "delete" ? "Collection area action failed" : "Deactivation failed", { description: cause instanceof Error ? cause.message : "Try again." });
    } finally { setMutation(false); mutationRef.current = false; }
  }

  const controls = pagination && pagination.total > 0 ? <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * pagination.limit + 1}–{Math.min(page * pagination.limit, pagination.total)} of {pagination.total} areas</p><div className="flex gap-2"><Button variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((n) => n - 1)}>Previous</Button><span className="self-center text-sm">Page {page} of {pagination.totalPages}</span><Button variant="outline" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((n) => n + 1)}>Next</Button></div></div> : null;
  return <section className="mx-auto grid w-full max-w-7xl gap-5"><header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-medium text-primary">Service coverage</p><h2 className="mt-1 text-2xl font-semibold">Collection Areas</h2><p className="mt-1 text-sm text-muted-foreground">Manage the cities and areas available for customer pickups.</p></div><Button type="button" onClick={() => { setForm({ name: "", city: "", description: "" }); setFormError(null); setCreateOpen(true); }}>Create area</Button></header>
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div className="grid gap-2"><label htmlFor="area-search" className="text-sm font-medium">Search name or city</label><Input id="area-search" value={searchInput} onChange={(e) => { setPage(1); setSearchInput(e.target.value); }} placeholder="Search areas" /></div><div className="grid gap-2"><label htmlFor="area-status" className="text-sm font-medium">Status</label><select id="area-status" className={inputClass} value={activeFilter} onChange={(e) => { setPage(1); setActiveFilter(e.target.value as "" | "true" | "false"); }}><option value="">All areas</option><option value="true">Active</option><option value="false">Inactive</option></select></div><div className="grid gap-2"><label htmlFor="area-sort" className="text-sm font-medium">Sort by</label><select id="area-sort" className={inputClass} value={sortBy} onChange={(e) => { setPage(1); setSortBy(e.target.value as SortBy); }}>{SORT_FIELDS.map((field) => <option key={field} value={field}>{field === "createdAt" ? "Created date" : field === "updatedAt" ? "Updated date" : field === "name" ? "Name" : "City"}</option>)}</select></div><div className="grid gap-2"><label htmlFor="area-order" className="text-sm font-medium">Order</label><select id="area-order" className={inputClass} value={sortOrder} onChange={(e) => { setPage(1); setSortOrder(e.target.value as "asc" | "desc"); }}><option value="desc">Descending</option><option value="asc">Ascending</option></select></div></div>
  {loading ? <div aria-label="Loading collection areas" className="grid gap-3"><Skeleton className="hidden h-64 w-full md:block" />{Array.from({ length: 3 }, (_, i) => <Card key={i} className="md:hidden"><CardContent className="grid gap-3"><Skeleton className="h-4 w-40" /><Skeleton className="h-4 w-52" /></CardContent></Card>)}</div> : null}
  {!loading && error ? <div role="alert" className="grid gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5"><h3 className="font-semibold">Collection areas unavailable</h3><p className="text-sm text-muted-foreground">{error}</p><Button type="button" variant="outline" className="justify-self-start" onClick={() => void refresh()}>Try again</Button></div> : null}
  {!loading && !error && areas.length === 0 ? <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center"><h3 className="font-semibold">{search || activeFilter ? "No areas match these filters" : "No collection areas yet"}</h3><p className="text-sm text-muted-foreground">{search || activeFilter ? "Adjust the filters to see other areas." : "Create an area to make it available for customer pickups."}</p></div> : null}
  {!loading && !error && areas.length > 0 ? <><div className="hidden overflow-x-auto rounded-xl border border-border md:block"><table className="w-full min-w-[54rem] text-left text-sm"><caption className="sr-only">Collection area results</caption><thead><tr className="border-b border-border bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground"><th scope="col" className="px-4 py-3">Area</th><th scope="col" className="px-4 py-3">Description</th><th scope="col" className="px-4 py-3">Status</th><th scope="col" className="px-4 py-3">Created</th><th scope="col" className="px-4 py-3">Actions</th></tr></thead><tbody>{areas.map((area) => <tr key={area.id} className="border-b border-border last:border-0"><td className="px-4 py-3"><Link href={`/admin/areas/${area.id}`} className="font-medium underline-offset-4 hover:underline">{area.name}</Link><p className="text-xs text-muted-foreground">{area.city}</p></td><td className="max-w-sm px-4 py-3">{area.description || "No description"}</td><td className="px-4 py-3"><Badge variant={area.isActive ? "default" : "secondary"}>{area.isActive ? "Active" : "Inactive"}</Badge></td><td className="px-4 py-3">{safeDate(area.createdAt)}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-2"><Link href={`/admin/areas/${area.id}`} className="underline underline-offset-4">Details</Link>{area.isActive ? <Button size="sm" variant="outline" disabled={mutation} onClick={() => setPendingAction({ kind: "deactivate", area })}>Deactivate</Button> : <Button size="sm" variant="outline" disabled={mutation} onClick={() => void activate(area)}>Activate</Button>}<Button size="sm" variant="destructive" disabled={mutation} onClick={() => setPendingAction({ kind: "delete", area })}>Delete</Button></div></td></tr>)}</tbody></table></div><ul className="grid gap-3 md:hidden">{areas.map((area) => <li key={area.id}><Card><CardContent className="grid gap-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><Link href={`/admin/areas/${area.id}`} className="font-medium underline">{area.name}</Link><p className="text-sm text-muted-foreground">{area.city}</p></div><Badge variant={area.isActive ? "default" : "secondary"}>{area.isActive ? "Active" : "Inactive"}</Badge></div><p className="text-sm">{area.description || "No description"}</p><p className="text-xs text-muted-foreground">Created {safeDate(area.createdAt)}</p><div className="flex flex-wrap gap-2"><Link href={`/admin/areas/${area.id}`} className="self-center text-sm underline">Details</Link>{area.isActive ? <Button size="sm" variant="outline" disabled={mutation} onClick={() => setPendingAction({ kind: "deactivate", area })}>Deactivate</Button> : <Button size="sm" variant="outline" disabled={mutation} onClick={() => void activate(area)}>Activate</Button>}<Button size="sm" variant="destructive" disabled={mutation} onClick={() => setPendingAction({ kind: "delete", area })}>Delete</Button></div></CardContent></Card></li>)}</ul>{controls}</> : null}
  <Dialog.Root open={createOpen} onOpenChange={(open) => { if (!open && !mutation) { setCreateOpen(false); setForm({ name: "", city: "", description: "" }); setFormError(null); } }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="create-area-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">Create collection area</Dialog.Title><Dialog.Description id="create-area-description" className="text-sm text-muted-foreground">New areas are active by default and available for customer pickup requests.</Dialog.Description><form className="grid gap-4" onSubmit={create}><label className="grid gap-2 text-sm font-medium">Name<Input required minLength={1} maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">City<Input required minLength={1} maxLength={100} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Description (optional)<textarea maxLength={500} className={`${inputClass} min-h-24 py-2`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>{formError ? <p role="alert" className="text-sm text-destructive">{formError}</p> : null}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={mutation} onClick={() => setCreateOpen(false)}>Cancel</Button><Button type="submit" disabled={mutation}>{mutation ? "Creating…" : "Create area"}</Button></div></form></Dialog.Content></Dialog.Portal></Dialog.Root>
  <Dialog.Root open={pendingAction !== null} onOpenChange={(open) => { if (!open && !mutation) setPendingAction(null); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="area-action-description" className="fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">{pendingAction?.kind === "delete" ? "Delete collection area?" : "Deactivate collection area?"}</Dialog.Title><Dialog.Description id="area-action-description" className="text-sm text-muted-foreground">{pendingAction?.kind === "delete" ? "If collection requests reference this area, it will be preserved and deactivated so historical requests retain their area reference and saved city. Otherwise it will be permanently deleted." : "The area will become unavailable for new customer requests. Existing request records remain preserved."}</Dialog.Description><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={mutation} onClick={() => setPendingAction(null)}>Cancel</Button><Button type="button" variant="destructive" disabled={mutation} onClick={() => pendingAction && void runAction(pendingAction)}>{mutation ? "Working…" : pendingAction?.kind === "delete" ? "Confirm delete" : "Confirm deactivation"}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
  </section>;
}
