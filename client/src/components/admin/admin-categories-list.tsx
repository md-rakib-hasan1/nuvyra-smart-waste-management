"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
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
import { formatCurrency } from "@/lib/format-currency";

type Category = { id: string; name: string; slug: string; description: string; pricePerKg: number; imageUrl: string; isActive: boolean; createdAt: string; updatedAt: string };
type Pagination = { page: number; limit: number; total: number; totalPages: number };
type SortBy = "name" | "pricePerKg" | "createdAt" | "updatedAt";
type FormState = { name: string; slug: string; description: string; pricePerKg: string; imageUrl: string };
type PendingAction = { kind: "deactivate" | "delete"; category: Category } | null;
type LoadResult = { ok: true; categories: Category[]; pagination: Pagination } | { ok: false; reason: "failed" | "stale" | "adjusted" | "unauthorized" };

const PAGE_SIZE = 20;
const SORT_FIELDS: SortBy[] = ["name", "pricePerKg", "createdAt", "updatedAt"];
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const dateFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric" });
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(Date.parse(value)); }
function parseCategory(value: unknown): Category | null {
  if (!isRecord(value) || typeof value._id !== "string" || !value._id || typeof value.name !== "string" || typeof value.slug !== "string" || typeof value.description !== "string" || typeof value.pricePerKg !== "number" || !Number.isFinite(value.pricePerKg) || typeof value.imageUrl !== "string" || typeof value.isActive !== "boolean" || !isDate(value.createdAt) || !isDate(value.updatedAt)) return null;
  return { id: value._id, name: value.name, slug: value.slug, description: value.description, pricePerKg: value.pricePerKg, imageUrl: value.imageUrl, isActive: value.isActive, createdAt: value.createdAt, updatedAt: value.updatedAt };
}
function parsePagination(value: unknown): Pagination | null {
  if (!isRecord(value)) return null;
  const { page, limit, total, totalPages } = value;
  if (![page, limit, total, totalPages].every((n) => typeof n === "number" && Number.isInteger(n)) || (page as number) < 1 || (limit as number) < 1 || (total as number) < 0 || (totalPages as number) !== Math.ceil((total as number) / (limit as number))) return null;
  return { page: page as number, limit: limit as number, total: total as number, totalPages: totalPages as number };
}
function parseList(value: unknown): { categories: Category[]; pagination: Pagination } | null {
  if (!isRecord(value) || value.success !== true || !Array.isArray(value.data)) return null;
  const pagination = parsePagination(value.pagination);
  if (!pagination) return null;
  const categories: Category[] = [];
  for (const item of value.data) { const category = parseCategory(item); if (!category) return null; categories.push(category); }
  return { categories, pagination };
}
function parseSingle(value: unknown): Category | null { return isRecord(value) && value.success === true ? parseCategory(value.data) : null; }
function isAcceptedResponseError(error: unknown) { return error instanceof ApiError && error.status >= 200 && error.status < 300; }
function safeDate(value: string) { return dateFormat.format(new Date(value)); }
function emptyForm(): FormState { return { name: "", slug: "", description: "", pricePerKg: "", imageUrl: "" }; }
function validateForm(form: FormState): string | null {
  const name = form.name.trim(); const slug = form.slug.trim(); const description = form.description.trim(); const price = Number(form.pricePerKg);
  if (name.length < 2 || name.length > 50) return "Name must be 2 to 50 characters.";
  if (slug.length < 2 || slug.length > 60 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return "Slug must be 2 to 60 lowercase letters, numbers, or hyphen-separated words.";
  if (description.length < 10 || description.length > 500) return "Description must be 10 to 500 characters.";
  if (!Number.isFinite(price) || price <= 0) return "Price per kg must be greater than zero.";
  try { new URL(form.imageUrl.trim()); } catch { return "Upload an image before creating the category."; }
  return null;
}

export function AdminCategoriesList() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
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
  const [form, setForm] = useState<FormState>(emptyForm());
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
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
    const token = getAuthToken();
    if (!token) { expire(); return { ok: false, reason: "unauthorized" }; }
    try {
      const parsed = parseList(await apiFetch<unknown>(`/api/categories?${queryString}`, { token }));
      if (sequence !== sequenceRef.current) return { ok: false, reason: "stale" };
      if (!parsed) { setError("The category response was not in the expected format. Try again."); return { ok: false, reason: "failed" }; }
      const requestedPage = Number(new URLSearchParams(queryString).get("page") ?? 1);
      if (parsed.pagination.total > 0 && requestedPage > parsed.pagination.totalPages) { changingPage = true; setPage(parsed.pagination.totalPages); return { ok: false, reason: "adjusted" }; }
      setCategories(parsed.categories); setPagination(parsed.pagination); return { ok: true, ...parsed };
    } catch (cause) {
      if (sequence !== sequenceRef.current) return { ok: false, reason: "stale" };
      if (cause instanceof ApiError && cause.status === 401) { expire(); return { ok: false, reason: "unauthorized" }; }
      setError(cause instanceof Error ? cause.message : "Categories could not be loaded."); return { ok: false, reason: "failed" };
    } finally { if (sequence === sequenceRef.current && !changingPage) setLoading(false); }
  }, [expire]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void load(query, ++sequenceRef.current); }); return () => { active = false; sequenceRef.current += 1; }; }, [load, query]);
  useEffect(() => { const timer = window.setTimeout(() => { setPage(1); setSearch(searchInput.trim()); }, 250); return () => window.clearTimeout(timer); }, [searchInput]);
  const refresh = useCallback(async (q = query) => load(q, ++sequenceRef.current), [load, query]);

  async function uploadImage() {
    if (!file || uploading || mutation) return;
    if (!ACCEPTED_TYPES.includes(file.type)) { setFormError("Choose a JPEG, PNG, WebP or GIF image."); return; }
    if (file.size > 5 * 1024 * 1024) { setFormError("Image must be 5 MB or smaller."); return; }
    const token = getAuthToken(); if (!token) { expire(); return; }
    setUploading(true); setFormError(null);
    try {
      const body = new FormData(); body.append("purpose", "category-image"); body.append("image", file);
      const base = process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000";
      const response = await fetch(new URL("/api/uploads/images", base), { method: "POST", headers: { Authorization: `Bearer ${token}` }, body });
      const raw = await response.text(); let parsed: unknown; try { parsed = JSON.parse(raw); } catch { parsed = undefined; }
      if (response.status === 401) { expire(); return; }
      if (!response.ok) throw new ApiError(response.status, isRecord(parsed) && typeof parsed.message === "string" ? parsed.message : "Image upload failed. Try again.");
      if (!isRecord(parsed) || parsed.success !== true || !isRecord(parsed.data) || parsed.data.purpose !== "category-image" || typeof parsed.data.imageUrl !== "string") throw new Error("The upload succeeded but returned an unexpected image URL.");
      const imageUrl = parsed.data.imageUrl;
      try { new URL(imageUrl); } catch { throw new Error("The upload succeeded but returned an invalid image URL."); }
      setForm((current) => ({ ...current, imageUrl })); setFile(null); toast.success("Category image uploaded");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      setFormError(cause instanceof Error ? cause.message : "Image upload failed. Try again.");
    } finally { setUploading(false); }
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (mutationRef.current) return;
    const issue = validateForm(form); if (issue) { setFormError(issue); return; }
    if (uploading || file) { setFormError("Upload the selected image before creating the category."); return; }
    const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setMutation(true); setFormError(null);
    let accepted = false; let created: Category | null = null;
    try {
      try { const result = await apiFetch<unknown>("/api/categories", { method: "POST", token, body: { name: form.name.trim(), slug: form.slug.trim(), description: form.description.trim(), pricePerKg: Number(form.pricePerKg), imageUrl: form.imageUrl.trim() } }); accepted = true; created = parseSingle(result); }
      catch (cause) { if (isAcceptedResponseError(cause)) accepted = true; else throw cause; }
      const refreshed = await refresh();
      if (!accepted) return;
      if (!created) { setCreateOpen(false); setForm(emptyForm()); setFile(null); setError(refreshed.ok ? "The category was submitted, but its final persisted result could not be confirmed. Review the refreshed list." : "The category request returned success, but its result could not be confirmed and the list could not be refreshed. Try again."); toast.error("Category creation outcome not confirmed"); return; }
      const detail = await apiFetch<unknown>(`/api/categories/${encodeURIComponent(created.id)}`, { token });
      const verified = parseSingle(detail);
      if (!verified || verified.name !== form.name.trim() || verified.slug !== form.slug.trim() || verified.description !== form.description.trim() || verified.pricePerKg !== Number(form.pricePerKg) || verified.imageUrl !== form.imageUrl.trim() || !verified.isActive) { setCreateOpen(false); setForm(emptyForm()); setFile(null); setError("Category creation succeeded, but the expected persisted result could not be confirmed from refreshed data. Try again."); toast.error("Category created; verification incomplete"); return; }
      if (!refreshed.ok) { setCreateOpen(false); setForm(emptyForm()); setFile(null); setError("The category was created and verified, but the list could not be refreshed. Try again."); toast.error("Category created", { description: "The list could not be refreshed. Use Try again to load the latest data." }); return; }
      setCreateOpen(false); setForm(emptyForm()); setFile(null); toast.success("Category created");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      setFormError(cause instanceof Error ? cause.message : "Category could not be created."); toast.error("Category creation failed", { description: cause instanceof Error ? cause.message : undefined });
    } finally { setMutation(false); mutationRef.current = false; }
  }

  async function runAction(action: Exclude<PendingAction, null>) {
    if (mutationRef.current) return; const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setMutation(true); let accepted = false; let response: unknown; let actionResult: "deleted" | "deactivated" | null = null;
    try {
      try { response = await apiFetch<unknown>(`/api/categories/${encodeURIComponent(action.category.id)}${action.kind === "deactivate" ? "/deactivate" : ""}`, { method: action.kind === "delete" ? "DELETE" : "PATCH", token }); accepted = true; }
      catch (cause) { if (isAcceptedResponseError(cause)) accepted = true; else throw cause; }
      if (action.kind === "delete" && isRecord(response) && response.success === true && isRecord(response.data) && (response.data.action === "deleted" || response.data.action === "deactivated") && parseCategory(response.data.category)) actionResult = response.data.action;
      else if (action.kind === "deactivate" && parseSingle(response)?.isActive === false) actionResult = "deactivated";
      else if (action.kind === "delete" && accepted) { setPendingAction(null); const refreshed = await refresh(); setError(refreshed.ok ? "The DELETE request returned success, but its outcome could not be confirmed. The category may have been deleted or deactivated. Review the refreshed list." : "The DELETE request returned success, but its outcome could not be confirmed. The category may have been deleted or deactivated, and the list could not be refreshed. Try again."); toast.error("Delete outcome not confirmed"); return; }
      if (!accepted || !actionResult) throw new Error("The response did not confirm the expected category action.");
      if (action.kind === "delete" && actionResult === "deleted") {
        try { await apiFetch<unknown>(`/api/categories/${encodeURIComponent(action.category.id)}`, { token }); setError("The category action succeeded, but refreshed data still contains the category. Try again."); toast.error("Category deletion not confirmed"); }
        catch (cause) { if (cause instanceof ApiError && cause.status === 404) { const refreshed = await refresh(); setPendingAction(null); if (!refreshed.ok) { setError("The category was deleted, but the list could not be refreshed. Try again."); toast.error("Category deleted", { description: "The list could not be refreshed." }); } else toast.success("Category permanently deleted"); } else if (cause instanceof ApiError && cause.status === 401) expire(); else throw cause; }
      } else {
        const fresh = parseSingle(await apiFetch<unknown>(`/api/categories/${encodeURIComponent(action.category.id)}`, { token }));
        const verified = fresh?.isActive === false;
        const refreshed = await refresh(); setPendingAction(null);
        if (!verified) { setError("The category action succeeded, but refreshed details did not confirm its inactive state. Try again."); toast.error("Category deactivation not confirmed"); }
        else if (!refreshed.ok) { setError("The category was deactivated, but the list could not be refreshed. Try again."); toast.error("Category deactivated", { description: "The list could not be refreshed." }); }
        else toast.success(action.kind === "delete" ? "Referenced category preserved and deactivated" : "Category deactivated");
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      if (accepted) { const refreshed = await refresh(); setPendingAction(null); setError(refreshed.ok ? "The action returned success, but the persisted result could not be confirmed. Review the refreshed list." : "The action returned success, but verification and list refresh failed. Try again."); toast.error("Category action outcome not confirmed"); }
      else toast.error(action.kind === "delete" ? "Category action failed" : "Deactivation failed", { description: cause instanceof Error ? cause.message : "Try again." });
    } finally { setMutation(false); mutationRef.current = false; }
  }

  async function activate(category: Category) {
    if (mutationRef.current) return;
    const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setMutation(true); let accepted = false;
    try {
      let response: unknown;
      try { response = await apiFetch<unknown>(`/api/categories/${encodeURIComponent(category.id)}/activate`, { method: "PATCH", token }); accepted = true; }
      catch (cause) { if (isAcceptedResponseError(cause)) accepted = true; else throw cause; }
      const returned = parseSingle(response);
      if (!accepted || !returned || !returned.isActive) throw new Error("The response did not confirm category activation.");
      const fresh = parseSingle(await apiFetch<unknown>(`/api/categories/${encodeURIComponent(category.id)}`, { token }));
      const refreshed = await refresh();
      if (!fresh?.isActive) { setError("The activation request succeeded, but refreshed details did not confirm the active state. Try again."); toast.error("Category activation not confirmed"); }
      else if (!refreshed.ok) { setError("The category was activated, but the list could not be refreshed. Try again."); toast.error("Category activated", { description: "The list could not be refreshed." }); }
      else toast.success("Category activated");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      if (accepted) { const refreshed = await refresh(); setError(refreshed.ok ? "The activation request returned success, but persisted state could not be confirmed. Review the refreshed list." : "The activation request returned success, but verification and list refresh failed. Try again."); toast.error("Category activation outcome not confirmed"); }
      else toast.error("Category activation failed", { description: cause instanceof Error ? cause.message : "Try again." });
    } finally { setMutation(false); mutationRef.current = false; }
  }

  const controls = pagination && pagination.total > 0 ? <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * pagination.limit + 1}–{Math.min(page * pagination.limit, pagination.total)} of {pagination.total} categories</p><div className="flex gap-2"><Button variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((n) => n - 1)}>Previous</Button><span className="self-center text-sm">Page {page} of {pagination.totalPages}</span><Button variant="outline" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((n) => n + 1)}>Next</Button></div></div> : null;

  return <section className="mx-auto grid w-full max-w-7xl gap-5"><header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-medium text-primary">Category catalog</p><h2 className="mt-1 text-2xl font-semibold">Manage Categories</h2><p className="mt-1 text-sm text-muted-foreground">Maintain category details, images, pricing, and availability.</p></div><Button type="button" onClick={() => { setForm(emptyForm()); setFile(null); setFormError(null); setCreateOpen(true); }}>Create category</Button></header>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div className="grid gap-2"><label htmlFor="category-search" className="text-sm font-medium">Search name or slug</label><Input id="category-search" value={searchInput} onChange={(e) => { setPage(1); setSearchInput(e.target.value); }} placeholder="Search categories" /></div><div className="grid gap-2"><label htmlFor="category-active-filter" className="text-sm font-medium">Status</label><select id="category-active-filter" className={inputClass} value={activeFilter} onChange={(e) => { setPage(1); setActiveFilter(e.target.value as "" | "true" | "false"); }}><option value="">All categories</option><option value="true">Active</option><option value="false">Inactive</option></select></div><div className="grid gap-2"><label htmlFor="category-sort" className="text-sm font-medium">Sort by</label><select id="category-sort" className={inputClass} value={sortBy} onChange={(e) => { setPage(1); setSortBy(e.target.value as SortBy); }}>{SORT_FIELDS.map((field) => <option key={field} value={field}>{field === "pricePerKg" ? "Price per kg" : field === "createdAt" ? "Created date" : field === "updatedAt" ? "Updated date" : "Name"}</option>)}</select></div><div className="grid gap-2"><label htmlFor="category-order" className="text-sm font-medium">Order</label><select id="category-order" className={inputClass} value={sortOrder} onChange={(e) => { setPage(1); setSortOrder(e.target.value as "asc" | "desc"); }}><option value="desc">Descending</option><option value="asc">Ascending</option></select></div></div>
    {loading ? <div aria-label="Loading categories" className="grid gap-3"><Skeleton className="hidden h-64 w-full md:block" />{Array.from({ length: 3 }, (_, i) => <Card key={i} className="md:hidden"><CardContent className="grid gap-3"><Skeleton className="h-4 w-40" /><Skeleton className="h-4 w-52" /></CardContent></Card>)}</div> : null}
    {!loading && error ? <div role="alert" className="grid gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5"><h3 className="font-semibold">Categories unavailable</h3><p className="text-sm text-muted-foreground">{error}</p><Button type="button" variant="outline" className="justify-self-start" onClick={() => void refresh()}>Try again</Button></div> : null}
    {!loading && !error && categories.length === 0 ? <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center"><h3 className="font-semibold">{search || activeFilter ? "No categories match these filters" : "No categories yet"}</h3><p className="text-sm text-muted-foreground">{search || activeFilter ? "Adjust or clear the filters to see other categories." : "Create a category to add it to the catalog."}</p></div> : null}
    {!loading && !error && categories.length > 0 ? <><div className="hidden overflow-x-auto rounded-xl border border-border md:block"><table className="w-full min-w-[62rem] text-left text-sm"><caption className="sr-only">Category results</caption><thead><tr className="border-b border-border bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground"><th scope="col" className="px-4 py-3">Category</th><th scope="col" className="px-4 py-3">Description</th><th scope="col" className="px-4 py-3">Price per kg</th><th scope="col" className="px-4 py-3">Status</th><th scope="col" className="px-4 py-3">Created</th><th scope="col" className="px-4 py-3">Actions</th></tr></thead><tbody>{categories.map((category) => <tr key={category.id} className="border-b border-border last:border-0"><td className="px-4 py-3"><div className="flex items-center gap-3"><Image src={category.imageUrl} alt={`${category.name} category`} width={48} height={48} unoptimized className="size-12 shrink-0 rounded-lg object-cover" /><div><Link href={`/admin/categories/${category.id}`} className="font-medium underline-offset-4 hover:underline">{category.name}</Link><p className="text-xs text-muted-foreground">{category.slug}</p></div></div></td><td className="max-w-xs px-4 py-3">{category.description}</td><td className="px-4 py-3">{formatCurrency(category.pricePerKg)} / kg</td><td className="px-4 py-3"><Badge variant={category.isActive ? "default" : "secondary"}>{category.isActive ? "Active" : "Inactive"}</Badge></td><td className="px-4 py-3">{safeDate(category.createdAt)}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-2"><Link href={`/admin/categories/${category.id}`} className="underline underline-offset-4">Details</Link>{category.isActive ? <Button size="sm" variant="outline" disabled={mutation} onClick={() => setPendingAction({ kind: "deactivate", category })}>Deactivate</Button> : <Button size="sm" variant="outline" disabled={mutation} onClick={() => void activate(category)}>Activate</Button>}<Button size="sm" variant="destructive" disabled={mutation} onClick={() => setPendingAction({ kind: "delete", category })}>Delete</Button></div></td></tr>)}</tbody></table></div><ul className="grid gap-3 md:hidden">{categories.map((category) => <li key={category.id}><Card><CardContent className="grid gap-3"><div className="flex items-start gap-3"><Image src={category.imageUrl} alt={`${category.name} category`} width={56} height={56} unoptimized className="size-14 shrink-0 rounded-lg object-cover" /><div className="min-w-0 flex-1"><div className="flex justify-between gap-2"><Link href={`/admin/categories/${category.id}`} className="font-medium underline">{category.name}</Link><Badge variant={category.isActive ? "default" : "secondary"}>{category.isActive ? "Active" : "Inactive"}</Badge></div><p className="text-xs text-muted-foreground">{category.slug}</p></div></div><p className="text-sm">{category.description}</p><p className="text-sm">{formatCurrency(category.pricePerKg)} / kg</p><p className="text-xs text-muted-foreground">Created {safeDate(category.createdAt)}</p><div className="flex flex-wrap gap-2"><Link href={`/admin/categories/${category.id}`} className="self-center text-sm underline">Details</Link>{category.isActive ? <Button size="sm" variant="outline" disabled={mutation} onClick={() => setPendingAction({ kind: "deactivate", category })}>Deactivate</Button> : <Button size="sm" variant="outline" disabled={mutation} onClick={() => void activate(category)}>Activate</Button>}<Button size="sm" variant="destructive" disabled={mutation} onClick={() => setPendingAction({ kind: "delete", category })}>Delete</Button></div></CardContent></Card></li>)}</ul>{controls}</> : null}
    <Dialog.Root open={createOpen} onOpenChange={(open) => { if (!open && !mutation && !uploading) { setCreateOpen(false); setForm(emptyForm()); setFile(null); setFormError(null); } }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="create-category-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">Create category</Dialog.Title><Dialog.Description id="create-category-description" className="text-sm text-muted-foreground">New categories are active by default. Upload a category image before saving.</Dialog.Description><form className="grid gap-4" onSubmit={submitCreate}><label className="grid gap-2 text-sm font-medium">Name<Input required minLength={2} maxLength={50} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Slug<Input required minLength={2} maxLength={60} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Description<textarea required minLength={10} maxLength={500} className={`${inputClass} min-h-24 py-2`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Price per kg<Input required type="number" min="0.0000001" step="any" value={form.pricePerKg} onChange={(e) => setForm({ ...form, pricePerKg: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Category image<Input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading || mutation} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setForm({ ...form, imageUrl: "" }); setFormError(null); }} /></label>{file ? <Button type="button" variant="outline" disabled={uploading || mutation} onClick={() => void uploadImage()}>{uploading ? "Uploading…" : "Upload selected image"}</Button> : null}{form.imageUrl ? <div className="flex items-center gap-3"><img src={form.imageUrl} alt="Uploaded category preview" className="size-16 rounded-lg object-cover" /><p className="text-sm text-muted-foreground">Image uploaded and ready.</p></div> : <p className="text-sm text-muted-foreground">Upload an image to continue.</p>}{formError ? <p role="alert" className="text-sm text-destructive">{formError}</p> : null}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={mutation || uploading} onClick={() => setCreateOpen(false)}>Cancel</Button><Button type="submit" disabled={mutation || uploading || !form.imageUrl}>{mutation ? "Creating…" : "Create category"}</Button></div></form></Dialog.Content></Dialog.Portal></Dialog.Root>
    <Dialog.Root open={pendingAction !== null} onOpenChange={(open) => { if (!open && !mutation) setPendingAction(null); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="category-action-description" className="fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">{pendingAction?.kind === "delete" ? "Delete category?" : "Deactivate category?"}</Dialog.Title><Dialog.Description id="category-action-description" className="text-sm text-muted-foreground">{pendingAction?.kind === "delete" ? "If collection requests reference this category, it will be preserved and deactivated. Otherwise it will be permanently deleted." : "The category will become inactive and remain in existing collection records."}</Dialog.Description><div className="flex justify-end gap-2"><Button variant="outline" disabled={mutation} onClick={() => setPendingAction(null)}>Cancel</Button><Button variant="destructive" disabled={mutation} onClick={() => pendingAction && void runAction(pendingAction)}>{mutation ? "Working…" : pendingAction?.kind === "delete" ? "Confirm delete" : "Confirm deactivation"}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
  </section>;
}
