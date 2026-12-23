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
import { PasswordInput } from "@/components/ui/password-input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

type Operator = { id: string; name: string; email: string; phoneNumber: string | null; role: "operator"; isActive: boolean; createdAt: string; updatedAt: string };
type Pagination = { page: number; limit: number; total: number; totalPages: number };
type SortBy = "name" | "email" | "createdAt" | "updatedAt";
type FormMode = "create" | "edit" | null;
type PendingAction = { kind: "deactivate" | "delete"; operator: Operator } | null;
type ListLoadResult = { ok: true; operators: Operator[]; pagination: Pagination } | { ok: false; reason: "failed" | "stale" | "page-adjusted" | "unauthorized" };

const SORT_FIELDS: SortBy[] = ["name", "email", "createdAt", "updatedAt"];
const PAGE_SIZE = 20;
const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const dateFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric" });
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(Date.parse(value)); }
function parseOperator(value: unknown): Operator | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id || typeof value.name !== "string" || typeof value.email !== "string" || (value.phoneNumber !== null && value.phoneNumber !== undefined && typeof value.phoneNumber !== "string") || value.role !== "operator" || typeof value.isActive !== "boolean" || !isDate(value.createdAt) || !isDate(value.updatedAt)) return null;
  return { id: value.id, name: value.name, email: value.email, phoneNumber: typeof value.phoneNumber === "string" ? value.phoneNumber : null, role: "operator", isActive: value.isActive, createdAt: value.createdAt, updatedAt: value.updatedAt };
}
function parsePagination(value: unknown): Pagination | null {
  if (!isRecord(value)) return null;
  const { page, limit, total, totalPages } = value;
  if (typeof page !== "number" || !Number.isInteger(page) || page < 1 || typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || typeof total !== "number" || !Number.isInteger(total) || total < 0 || typeof totalPages !== "number" || totalPages !== Math.ceil(total / limit)) return null;
  return { page, limit, total, totalPages };
}
function parseList(value: unknown): { operators: Operator[]; pagination: Pagination } | null {
  if (!isRecord(value) || value.success !== true || !Array.isArray(value.data)) return null;
  const pagination = parsePagination(value.pagination);
  if (!pagination) return null;
  const operators: Operator[] = [];
  for (const entry of value.data) { const operator = parseOperator(entry); if (!operator) return null; operators.push(operator); }
  return { operators, pagination };
}
function errorMessage(error: unknown, fallback: string) { return error instanceof Error && error.message ? error.message : fallback; }
function formatDate(value: string) { return dateFormat.format(new Date(value)); }

export function AdminOperatorsList() {
  const router = useRouter();
  const [operators, setOperators] = useState<Operator[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [queryInput, setQueryInput] = useState("");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");
  const [sortBy, setSortBy] = useState<SortBy>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<FormMode>(null);
  const [editing, setEditing] = useState<Operator | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [mutation, setMutation] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({ fullName: "", email: "", phoneNumber: "", temporaryPassword: "" });
  const sequenceRef = useRef(0);
  const mutationRef = useRef(false);
  const expiredRef = useRef(false);

  const expireSession = useCallback(() => { if (expiredRef.current) return; expiredRef.current = true; clearAuthToken(); router.replace("/login"); }, [router]);
  const makeQuery = (pageNumber: number, searchValue = search, activeValue = activeFilter, limit = PAGE_SIZE) => { const params = new URLSearchParams(); if (searchValue) params.set("search", searchValue); if (activeValue) params.set("isActive", activeValue); params.set("page", String(pageNumber)); params.set("limit", String(limit)); params.set("sortBy", sortBy); params.set("sortOrder", sortOrder); return params.toString(); };
  const query = makeQuery(page);

  const loadOperators = useCallback(async (queryString: string, sequence: number): Promise<ListLoadResult> => {
    let movingPage = false;
    setLoading(true); setError(null);
    const token = getAuthToken();
    if (!token) { expireSession(); return { ok: false, reason: "unauthorized" }; }
    try {
      const parsed = parseList(await apiFetch<unknown>(`/api/operators?${queryString}`, { token }));
      if (sequence !== sequenceRef.current) return { ok: false, reason: "stale" };
      if (!parsed) { setError("The Operator response was not in the expected format. Retry to load it again."); return { ok: false, reason: "failed" }; }
      const requestedPage = Number(new URLSearchParams(queryString).get("page") ?? 1);
      if (parsed.pagination.total > 0 && requestedPage > parsed.pagination.totalPages) { movingPage = true; setPage(Math.max(1, parsed.pagination.totalPages)); return { ok: false, reason: "page-adjusted" }; }
      setOperators(parsed.operators); setPagination(parsed.pagination);
      return { ok: true, operators: parsed.operators, pagination: parsed.pagination };
    } catch (cause) {
      if (sequence !== sequenceRef.current) return { ok: false, reason: "stale" };
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return { ok: false, reason: "unauthorized" }; }
      setError(errorMessage(cause, "Operators could not be loaded."));
      return { ok: false, reason: "failed" };
    } finally { if (sequence === sequenceRef.current && !movingPage) setLoading(false); }
  }, [expireSession]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (!active) return; const sequence = ++sequenceRef.current; void loadOperators(query, sequence); });
    return () => { active = false; sequenceRef.current += 1; };
  }, [loadOperators, query]);

  const refresh = useCallback(async (queryString = query) => {
    const sequence = ++sequenceRef.current;
    return loadOperators(queryString, sequence);
  }, [loadOperators, query]);

  async function verifyOperatorInList(operatorId: string, email: string, predicate: (operator: Operator | undefined) => boolean) {
    const token = getAuthToken();
    if (!token) { expireSession(); throw new ApiError(401, "Authentication required"); }
    const result = parseList(await apiFetch<unknown>(`/api/operators?${makeQuery(1, email, "", 100)}`, { token }));
    if (!result) return false;
    return predicate(result.operators.find((operator) => operator.id === operatorId));
  }

  async function refreshAndVerify(operatorId: string, email: string, predicate: (operator: Operator | undefined) => boolean): Promise<"verified" | "refresh-failed" | "not-confirmed" | "unauthorized"> {
    const refreshed = await refresh(makeQuery(1));
    if (!refreshed.ok) return refreshed.reason === "unauthorized" ? "unauthorized" : "refresh-failed";
    setPage(1);
    try { return await verifyOperatorInList(operatorId, email, predicate) ? "verified" : "not-confirmed"; }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return "unauthorized"; }
      return "not-confirmed";
    }
  }

  function showRefreshFailure(actionDescription: string) {
    setLoading(false);
    setError(`${actionDescription} succeeded, but the Operator list could not be refreshed. Try loading it again.`);
    toast.error(`${actionDescription} succeeded`, { description: "The list could not be refreshed. Use Try again to load the latest data." });
  }

  function showVerificationFailure(actionDescription: string) {
    setLoading(false);
    setError(`${actionDescription} succeeded, but the expected Operator state could not be confirmed from a fresh list response. Try again.`);
    toast.error(`${actionDescription} succeeded`, { description: "The refreshed list did not confirm the expected persisted state." });
  }

  async function handleAmbiguousDeleteResponse() {
    setPendingAction(null);
    const refreshed = await refresh(makeQuery(1));
    setPage(1);
    if (!refreshed.ok && refreshed.reason === "unauthorized") return;
    setLoading(false);
    const refreshFailed = !refreshed.ok;
    setError(refreshFailed
      ? "The DELETE request returned success, but its final outcome could not be confirmed. The Operator may have been deleted or deactivated, and the list could not be refreshed. Try again."
      : "The DELETE request returned success, but its final outcome could not be confirmed. The Operator may have been deleted or deactivated. The list was refreshed; review it before taking another action.");
    toast.error("Delete outcome not confirmed", { description: refreshFailed
      ? "The Operator may have been deleted or deactivated. The list could not be refreshed; use Try again to load the latest data."
      : "The Operator may have been deleted or deactivated. Review the refreshed list before taking another action." });
  }

  function openCreate() { setEditing(null); setForm({ fullName: "", email: "", phoneNumber: "", temporaryPassword: "" }); setFormError(null); setMode("create"); }
  function openEdit(operator: Operator) { setEditing(operator); setForm({ fullName: operator.name, email: operator.email, phoneNumber: operator.phoneNumber ?? "", temporaryPassword: "" }); setFormError(null); setMode("edit"); }
  function validForm() {
    const name = form.fullName.trim(); const phone = form.phoneNumber.trim();
    if (name.length < 2 || name.length > 100) return "Name must be between 2 and 100 characters.";
    if (phone.length < 7 || phone.length > 25 || !/^\+?[0-9\s()-]+$/.test(phone) || phone.replace(/\D/g, "").length < 7 || phone.replace(/\D/g, "").length > 15) return "Enter a valid phone number (7–15 digits).";
    if (mode === "create" && !form.email.trim()) return "Email is required.";
    if (mode === "create" && (form.temporaryPassword.length < 8 || form.temporaryPassword.length > 128)) return "Temporary password must be 8–128 characters.";
    return null;
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutationRef.current || !mode || (mode === "edit" && !editing)) return;
    const validation = validForm(); if (validation) { setFormError(validation); return; }
    const token = getAuthToken(); if (!token) { expireSession(); return; }
    mutationRef.current = true; setMutation(true); setFormError(null);
    let mutationSucceeded = false;
    try {
      if (mode === "create") {
        const created = await apiFetch<unknown>("/api/operators", { method: "POST", token, body: { fullName: form.fullName.trim(), email: form.email.trim(), phoneNumber: form.phoneNumber.trim(), temporaryPassword: form.temporaryPassword } });
        mutationSucceeded = true;
        setForm((current) => ({ ...current, temporaryPassword: "" }));
        setMode(null);
        const createdId = isRecord(created) && isRecord(created.data) && typeof created.data.id === "string" ? created.data.id : null;
        const refreshed = await refresh(makeQuery(1));
        setPage(1);
        if (!refreshed.ok) {
          if (refreshed.reason !== "unauthorized") showRefreshFailure("Operator creation");
        } else if (!createdId) showVerificationFailure("Operator creation");
        else {
          try {
            const verified = await verifyOperatorInList(createdId, form.email.trim(), (operator) => Boolean(operator && operator.name === form.fullName.trim() && operator.phoneNumber === form.phoneNumber.trim()));
            if (verified) toast.success("Operator created"); else showVerificationFailure("Operator creation");
          } catch (cause) {
            if (cause instanceof ApiError && cause.status === 401) expireSession();
            else showVerificationFailure("Operator creation");
          }
        }
      } else if (editing) {
        await apiFetch<unknown>(`/api/operators/${encodeURIComponent(editing.id)}`, { method: "PATCH", token, body: { fullName: form.fullName.trim(), phoneNumber: form.phoneNumber.trim() } });
        mutationSucceeded = true;
        setMode(null);
        const outcome = await refreshAndVerify(editing.id, editing.email, (operator) => Boolean(operator && operator.name === form.fullName.trim() && operator.phoneNumber === form.phoneNumber.trim() && operator.isActive === editing.isActive));
        if (outcome === "refresh-failed") showRefreshFailure("Operator update");
        else if (outcome === "not-confirmed") showVerificationFailure("Operator update");
        else if (outcome === "verified") toast.success("Operator updated");
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; }
      if (mutationSucceeded) { showVerificationFailure(mode === "create" ? "Operator creation" : "Operator update"); return; }
      const message = cause instanceof ApiError && cause.status === 409 ? "An account with this email already exists." : cause instanceof ApiError && cause.status === 400 ? cause.message : cause instanceof ApiError && cause.status >= 500 ? "The server could not save this Operator. Try again." : "The Operator could not be saved. Check your connection and try again.";
      setFormError(message);
    } finally { mutationRef.current = false; setMutation(false); }
  }

  async function changeState(action: Exclude<PendingAction, null>) {
    if (mutationRef.current) return;
    const token = getAuthToken(); if (!token) { expireSession(); return; }
    mutationRef.current = true; setMutation(true);
    let deleteHttpSucceeded = false;
    let deleteAction: "deleted" | "deactivated" | null = null;
    try {
      if (action.kind === "deactivate") {
        await apiFetch<unknown>(`/api/operators/${encodeURIComponent(action.operator.id)}/deactivate`, { method: "PATCH", token });
      } else {
        let response: unknown;
        try {
          response = await apiFetch<unknown>(`/api/operators/${encodeURIComponent(action.operator.id)}`, { method: "DELETE", token });
          deleteHttpSucceeded = true;
        } catch (cause) {
          if (cause instanceof ApiError && cause.status >= 200 && cause.status < 300) deleteHttpSucceeded = true;
          else throw cause;
        }
        if (!isRecord(response) || response.success !== true || !isRecord(response.data) || (response.data.action !== "deleted" && response.data.action !== "deactivated") || (response.data.action === "deactivated" && !parseOperator(response.data.operator))) {
          await handleAmbiguousDeleteResponse();
          return;
        }
        deleteAction = response.data.action;
      }
      setPendingAction(null);
      const expected = action.kind === "deactivate" || deleteAction === "deactivated" ? (operator: Operator | undefined) => Boolean(operator && !operator.isActive) : (operator: Operator | undefined) => operator === undefined;
      const outcome = await refreshAndVerify(action.operator.id, action.operator.email, expected);
      const label = action.kind === "deactivate" ? "Operator deactivation" : deleteAction === "deleted" ? "Operator deletion" : "Operator deactivation";
      if (outcome === "refresh-failed") {
        const known = deleteAction === "deleted" ? "Operator permanently deleted" : deleteAction === "deactivated" ? "Operator retained and deactivated" : "Operator deactivated";
        setLoading(false); setError(`${known}, but the Operator list could not be refreshed. Try loading it again.`);
        toast.error(known, { description: "The action succeeded, but the list could not be refreshed. Use Try again to load the latest data." });
      } else if (outcome === "not-confirmed") showVerificationFailure(label);
      else if (outcome === "verified" && action.kind === "deactivate") toast.success("Operator deactivated", { description: "Existing assignments were preserved. Deactivation does not revoke existing sessions." });
      else if (outcome === "verified" && deleteAction === "deleted") toast.success("Operator permanently deleted", { description: "The unused Operator account was removed." });
      else if (outcome === "verified") toast.success("Operator deactivated", { description: "Assigned requests exist, so the account and its history were preserved and the Operator was deactivated." });
    } catch (cause) {
      if (action.kind === "delete" && deleteHttpSucceeded && !deleteAction) { await handleAmbiguousDeleteResponse(); return; }
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; }
      toast.error(action.kind === "delete" ? "Operator action failed" : "Deactivation failed", { description: cause instanceof ApiError && cause.status === 404 ? "This Operator no longer exists. Refresh the list." : cause instanceof ApiError && cause.status === 403 ? "Your account is not allowed to make this change." : cause instanceof ApiError && cause.status >= 500 ? "The server could not complete the action. Try again." : "The action could not be completed. Check your connection and try again." });
    } finally { mutationRef.current = false; setMutation(false); }
  }

  async function activate(operator: Operator) {
    if (mutationRef.current) return;
    const token = getAuthToken(); if (!token) { expireSession(); return; }
    mutationRef.current = true; setMutation(true);
    try {
      await apiFetch<unknown>(`/api/operators/${encodeURIComponent(operator.id)}/activate`, { method: "PATCH", token });
      const outcome = await refreshAndVerify(operator.id, operator.email, (updated) => Boolean(updated?.isActive));
      if (outcome === "refresh-failed") showRefreshFailure("Operator activation");
      else if (outcome === "not-confirmed") showVerificationFailure("Operator activation");
      else if (outcome === "verified") toast.success("Operator activated");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; }
      toast.error("Activation failed", { description: cause instanceof ApiError && cause.status === 404 ? "This Operator no longer exists." : cause instanceof ApiError && cause.status === 403 ? "Your account is not allowed to activate this Operator." : "The Operator could not be activated. Try again." });
    } finally { mutationRef.current = false; setMutation(false); }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setPage(1); setSearch(queryInput.trim()); }
  function pageControls() {
    if (!pagination || pagination.total === 0) return null;
    return <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * pagination.limit + 1}–{Math.min(page * pagination.limit, pagination.total)} of {pagination.total} Operators</p><div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</Button><span className="text-sm text-muted-foreground">Page {page} of {pagination.totalPages}</span><Button type="button" variant="outline" size="sm" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div>;
  }

  return <section className="grid gap-5" aria-busy={loading || mutation}>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Manage Operators</h2><p className="mt-1 text-sm text-muted-foreground">Search, review and manage Operator accounts.</p></div><Button type="button" onClick={openCreate}>Create Operator</Button></div>
    <div className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-3"><form role="search" className="grid gap-2 md:col-span-2" onSubmit={submitSearch}><label className="text-sm font-medium" htmlFor="operator-search">Search Operators</label><div className="flex gap-2"><Input id="operator-search" value={queryInput} maxLength={100} onChange={(event) => setQueryInput(event.target.value)} placeholder="Name, email or phone" /><Button type="submit" variant="outline">Search</Button></div></form><div className="grid gap-2"><label className="text-sm font-medium" htmlFor="operator-active-filter">Account status</label><select id="operator-active-filter" className={inputClass} value={activeFilter} onChange={(event) => { setPage(1); setActiveFilter(event.target.value as "" | "true" | "false"); }}><option value="">All Operators</option><option value="true">Active</option><option value="false">Inactive</option></select></div><div className="grid gap-2"><label className="text-sm font-medium" htmlFor="operator-sort">Sort by</label><select id="operator-sort" className={inputClass} value={sortBy} onChange={(event) => { setPage(1); setSortBy(event.target.value as SortBy); }}>{SORT_FIELDS.map((field) => <option key={field} value={field}>{field === "createdAt" ? "Created date" : field === "updatedAt" ? "Updated date" : field}</option>)}</select></div><div className="grid gap-2"><label className="text-sm font-medium" htmlFor="operator-sort-order">Order</label><select id="operator-sort-order" className={inputClass} value={sortOrder} onChange={(event) => { setPage(1); setSortOrder(event.target.value as "asc" | "desc"); }}><option value="desc">Descending</option><option value="asc">Ascending</option></select></div></div>
    {loading ? <div aria-label="Loading Operators" className="grid gap-3"><Skeleton className="hidden h-64 w-full md:block" />{Array.from({ length: 3 }, (_, index) => <Card key={index} className="md:hidden"><CardContent className="grid gap-3"><Skeleton className="h-4 w-40" /><Skeleton className="h-4 w-52" /></CardContent></Card>)}</div> : null}
    {!loading && error ? <div role="alert" className="grid gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5"><h3 className="font-semibold">Operators unavailable</h3><p className="text-sm text-muted-foreground">{error}</p><Button type="button" variant="outline" className="justify-self-start" onClick={() => void refresh()}>Try again</Button></div> : null}
    {!loading && !error && operators.length === 0 ? <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center"><h3 className="font-semibold">{search || activeFilter ? "No Operators match these filters" : "No Operators yet"}</h3><p className="text-sm text-muted-foreground">{search || activeFilter ? "Adjust or clear the filters to see other Operators." : "Create an Operator account to get started."}</p>{search || activeFilter ? <Button type="button" variant="outline" onClick={() => { setQueryInput(""); setSearch(""); setActiveFilter(""); setPage(1); }}>Clear filters</Button> : null}</div> : null}
    {!loading && !error && operators.length > 0 ? <><div className="hidden overflow-x-auto rounded-xl border border-border md:block"><table className="w-full min-w-[60rem] text-left text-sm"><caption className="sr-only">Operator account results</caption><thead><tr className="border-b border-border bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground"><th scope="col" className="px-4 py-3">Operator</th><th scope="col" className="px-4 py-3">Phone</th><th scope="col" className="px-4 py-3">Status</th><th scope="col" className="px-4 py-3">Created</th><th scope="col" className="px-4 py-3">Actions</th></tr></thead><tbody>{operators.map((operator) => <tr key={operator.id} className="border-b border-border last:border-0"><td className="px-4 py-3"><Link href={`/admin/operators/${operator.id}`} className="font-medium underline-offset-4 hover:underline">{operator.name}</Link><p className="text-xs text-muted-foreground">{operator.email}</p></td><td className="px-4 py-3">{operator.phoneNumber || "Not available"}</td><td className="px-4 py-3"><Badge variant={operator.isActive ? "default" : "secondary"}>{operator.isActive ? "Active" : "Inactive"}</Badge></td><td className="px-4 py-3">{formatDate(operator.createdAt)}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={mutation} onClick={() => openEdit(operator)}>Edit</Button>{operator.isActive ? <Button type="button" size="sm" variant="outline" disabled={mutation} onClick={() => setPendingAction({ kind: "deactivate", operator })}>Deactivate</Button> : <Button type="button" size="sm" variant="outline" disabled={mutation} onClick={() => void activate(operator)}>Activate</Button>}<Button type="button" size="sm" variant="destructive" disabled={mutation} onClick={() => setPendingAction({ kind: "delete", operator })}>Delete</Button></div></td></tr>)}</tbody></table></div><ul className="grid gap-3 md:hidden">{operators.map((operator) => <li key={operator.id}><Card><CardContent className="grid gap-3"><div className="flex items-start justify-between gap-3"><div><Link className="font-medium underline-offset-4 hover:underline" href={`/admin/operators/${operator.id}`}>{operator.name}</Link><p className="text-sm text-muted-foreground">{operator.email}</p></div><Badge variant={operator.isActive ? "default" : "secondary"}>{operator.isActive ? "Active" : "Inactive"}</Badge></div><p className="text-sm">Phone: {operator.phoneNumber || "Not available"}</p><p className="text-xs text-muted-foreground">Created {formatDate(operator.createdAt)}</p><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={mutation} onClick={() => openEdit(operator)}>Edit</Button>{operator.isActive ? <Button type="button" size="sm" variant="outline" disabled={mutation} onClick={() => setPendingAction({ kind: "deactivate", operator })}>Deactivate</Button> : <Button type="button" size="sm" variant="outline" disabled={mutation} onClick={() => void activate(operator)}>Activate</Button>}<Button type="button" size="sm" variant="destructive" disabled={mutation} onClick={() => setPendingAction({ kind: "delete", operator })}>Delete</Button></div></CardContent></Card></li>)}</ul>{pageControls()}</> : null}

    <Dialog.Root open={mode !== null} onOpenChange={(open) => { if (!open && !mutation) { setMode(null); setForm((current) => ({ ...current, temporaryPassword: "" })); } }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="operator-form-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">{mode === "create" ? "Create Operator" : "Edit Operator"}</Dialog.Title><Dialog.Description id="operator-form-description" className="text-sm text-muted-foreground">{mode === "create" ? "Create an Operator account. The temporary password is sent securely and is not returned by the API." : "Update the Operator name and phone number. Email cannot be changed here."}</Dialog.Description><form className="grid gap-4" onSubmit={submitForm}><div className="grid gap-2"><label htmlFor="operator-full-name" className="text-sm font-medium">Full name</label><Input id="operator-full-name" required minLength={2} maxLength={100} autoComplete="name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></div>{mode === "create" ? <><div className="grid gap-2"><label htmlFor="operator-email" className="text-sm font-medium">Email</label><Input id="operator-email" required type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></div><div className="grid gap-2"><label htmlFor="operator-password" className="text-sm font-medium">Temporary password</label><PasswordInput id="operator-password" required minLength={8} maxLength={128} autoComplete="new-password" value={form.temporaryPassword} onChange={(event) => setForm({ ...form, temporaryPassword: event.target.value })} /></div></> : null}<div className="grid gap-2"><label htmlFor="operator-phone" className="text-sm font-medium">Phone number</label><Input id="operator-phone" required type="tel" autoComplete="tel" value={form.phoneNumber} onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })} /></div>{formError ? <p role="alert" className="text-sm text-destructive">{formError}</p> : null}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={mutation} onClick={() => { setMode(null); setForm((current) => ({ ...current, temporaryPassword: "" })); }}>Cancel</Button><Button type="submit" disabled={mutation}>{mutation ? "Saving..." : mode === "create" ? "Create Operator" : "Save changes"}</Button></div></form></Dialog.Content></Dialog.Portal></Dialog.Root>
    <Dialog.Root open={pendingAction !== null} onOpenChange={(open) => { if (!open && !mutation) setPendingAction(null); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="operator-action-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">{pendingAction?.kind === "delete" ? "Delete Operator" : "Deactivate Operator"}</Dialog.Title><Dialog.Description id="operator-action-description" className="text-sm text-muted-foreground">{pendingAction?.kind === "delete" ? "If this Operator has assigned requests, the backend will preserve the account and assignments and deactivate it. Otherwise the account will be permanently deleted." : "The Operator will be marked inactive. Existing assignments are preserved; this does not revoke existing sessions."}</Dialog.Description><p className="font-medium">{pendingAction?.operator.name}</p><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={mutation} onClick={() => setPendingAction(null)}>Cancel</Button><Button type="button" variant="destructive" disabled={mutation} onClick={() => pendingAction && void changeState(pendingAction)}>{mutation ? "Working..." : pendingAction?.kind === "delete" ? "Confirm delete" : "Confirm deactivation"}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
  </section>;
}
