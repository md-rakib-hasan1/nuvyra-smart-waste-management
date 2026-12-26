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
import { formatCurrency } from "@/lib/format-currency";

type Category = { id: string; name: string; slug: string; description: string; pricePerKg: number; imageUrl: string; isActive: boolean; createdAt: string; updatedAt: string };
type FormState = { name: string; slug: string; description: string; pricePerKg: string; imageUrl: string };
type PageState = { status: "loading" } | { status: "ready"; category: Category } | { status: "not-found" } | { status: "error"; message: string };
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(Date.parse(value)); }
function parseCategory(value: unknown): Category | null {
  if (!isRecord(value) || typeof value._id !== "string" || !value._id || typeof value.name !== "string" || typeof value.slug !== "string" || typeof value.description !== "string" || typeof value.pricePerKg !== "number" || !Number.isFinite(value.pricePerKg) || typeof value.imageUrl !== "string" || typeof value.isActive !== "boolean" || !isDate(value.createdAt) || !isDate(value.updatedAt)) return null;
  return { id: value._id, name: value.name, slug: value.slug, description: value.description, pricePerKg: value.pricePerKg, imageUrl: value.imageUrl, isActive: value.isActive, createdAt: value.createdAt, updatedAt: value.updatedAt };
}
function parseSingle(value: unknown): Category | null { return isRecord(value) && value.success === true ? parseCategory(value.data) : null; }
function acceptedResponseError(error: unknown) { return error instanceof ApiError && error.status >= 200 && error.status < 300; }
function toForm(category: Category): FormState { return { name: category.name, slug: category.slug, description: category.description, pricePerKg: String(category.pricePerKg), imageUrl: category.imageUrl }; }
function validationError(form: FormState): string | null {
  if (form.name.trim().length < 2 || form.name.trim().length > 50) return "Name must be 2 to 50 characters.";
  if (form.slug.trim().length < 2 || form.slug.trim().length > 60 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) return "Slug must be 2 to 60 lowercase letters, numbers, or hyphen-separated words.";
  if (form.description.trim().length < 10 || form.description.trim().length > 500) return "Description must be 10 to 500 characters.";
  if (!Number.isFinite(Number(form.pricePerKg)) || Number(form.pricePerKg) <= 0) return "Price per kg must be greater than zero.";
  try { new URL(form.imageUrl.trim()); } catch { return "Image URL must be valid."; }
  return null;
}

export function AdminCategoryDetails({ categoryId }: { categoryId: string }) {
  const router = useRouter();
  const [state, setState] = useState<PageState>({ status: "loading" });
  const [editOpen, setEditOpen] = useState(false);
  const [action, setAction] = useState<"activate" | "deactivate" | "delete" | null>(null);
  const [form, setForm] = useState<FormState>({ name: "", slug: "", description: "", pricePerKg: "", imageUrl: "" });
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sequenceRef = useRef(0);
  const mutationRef = useRef(false);
  const expiredRef = useRef(false);
  const expire = useCallback(() => { if (expiredRef.current) return; expiredRef.current = true; clearAuthToken(); router.replace("/login"); }, [router]);

  const load = useCallback(async () => {
    const sequence = ++sequenceRef.current; setState({ status: "loading" });
    const token = getAuthToken(); if (!token) { expire(); return false; }
    try {
      const response = await apiFetch<unknown>(`/api/categories/${encodeURIComponent(categoryId)}`, { token });
      if (sequence !== sequenceRef.current) return false;
      const category = parseSingle(response);
      if (!category) { setState({ status: "error", message: "The category response was not in the expected format." }); return false; }
      setState({ status: "ready", category }); return true;
    } catch (cause) {
      if (sequence !== sequenceRef.current) return false;
      if (cause instanceof ApiError && cause.status === 401) { expire(); return false; }
      if (cause instanceof ApiError && cause.status === 404) { setState({ status: "not-found" }); return false; }
      setState({ status: "error", message: cause instanceof Error ? cause.message : "Category details could not be loaded." }); return false;
    }
  }, [categoryId, expire]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void load(); }); return () => { active = false; sequenceRef.current += 1; }; }, [load]);

  async function uploadImage() {
    if (!file || uploading || saving) return;
    if (!ACCEPTED_TYPES.includes(file.type)) { setError("Choose a JPEG, PNG, WebP or GIF image."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("Image must be 5 MB or smaller."); return; }
    const token = getAuthToken(); if (!token) { expire(); return; }
    setUploading(true); setError(null);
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
    } catch (cause) { if (cause instanceof ApiError && cause.status === 401) { expire(); return; } setError(cause instanceof Error ? cause.message : "Image upload failed. Try again."); }
    finally { setUploading(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (mutationRef.current || state.status !== "ready") return;
    const issue = validationError(form); if (issue) { setError(issue); return; }
    if (file || uploading) { setError("Upload the selected image before saving."); return; }
    const original = state.category;
    const body: Record<string, unknown> = {};
    if (form.name.trim() !== original.name) body.name = form.name.trim();
    if (form.slug.trim() !== original.slug) body.slug = form.slug.trim();
    if (form.description.trim() !== original.description) body.description = form.description.trim();
    if (Number(form.pricePerKg) !== original.pricePerKg) body.pricePerKg = Number(form.pricePerKg);
    if (form.imageUrl.trim() !== original.imageUrl) body.imageUrl = form.imageUrl.trim();
    if (Object.keys(body).length === 0) { setEditOpen(false); return; }
    const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setSaving(true); setError(null); let accepted = false; let returned: Category | null = null;
    try {
      try { returned = parseSingle(await apiFetch<unknown>(`/api/categories/${encodeURIComponent(categoryId)}`, { method: "PATCH", token, body })); accepted = true; }
      catch (cause) { if (acceptedResponseError(cause)) accepted = true; else throw cause; }
      const expectedReturned = returned && Object.entries(body).every(([key, value]) => returned?.[key as keyof Category] === value);
      if (!accepted || !expectedReturned) throw new Error("The update response did not confirm the requested category fields.");
      const ok = await load();
      if (!ok) { setError("The update succeeded, but refreshed category details could not confirm the saved values. Try again."); toast.error("Category updated; verification incomplete"); }
      else {
        const fresh = await apiFetch<unknown>(`/api/categories/${encodeURIComponent(categoryId)}`, { token });
        const verified = parseSingle(fresh);
        if (!verified || !Object.entries(body).every(([key, value]) => verified[key as keyof Category] === value)) { setError("The update succeeded, but refreshed details did not match the requested values. Try again."); toast.error("Category update not confirmed"); }
        else { setEditOpen(false); toast.success("Category updated"); }
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      if (accepted) { await load(); setError("The update returned success, but its persisted result could not be confirmed. Try again."); toast.error("Category update outcome not confirmed"); }
      else { setError(cause instanceof Error ? cause.message : "Category could not be updated."); toast.error("Category update failed", { description: cause instanceof Error ? cause.message : undefined }); }
    } finally { setSaving(false); mutationRef.current = false; }
  }

  async function runAction(kind: "activate" | "deactivate" | "delete") {
    if (mutationRef.current || state.status !== "ready") return;
    const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setSaving(true); setError(null); let accepted = false; let response: unknown;
    try {
      const path = `/api/categories/${encodeURIComponent(categoryId)}${kind === "delete" ? "" : `/${kind}`}`;
      try { response = await apiFetch<unknown>(path, { method: kind === "delete" ? "DELETE" : "PATCH", token }); accepted = true; }
      catch (cause) { if (acceptedResponseError(cause)) accepted = true; else throw cause; }
      let expected: "deleted" | "deactivated" | "activated" | null = null;
      if (kind === "delete" && isRecord(response) && response.success === true && isRecord(response.data) && (response.data.action === "deleted" || response.data.action === "deactivated") && parseCategory(response.data.category)) expected = response.data.action;
      if (kind === "activate" && parseSingle(response)?.isActive === true) expected = "activated";
      if (kind === "deactivate" && parseSingle(response)?.isActive === false) expected = "deactivated";
      if (!accepted || !expected) {
        await load(); setAction(null);
        const message = kind === "delete" ? "The DELETE request returned success, but its final outcome could not be confirmed. The category may have been deleted or deactivated. Try again to refresh." : "The request returned success, but the category state could not be confirmed. Try again to refresh.";
        setState({ status: "error", message });
        toast.error(kind === "delete" ? "Delete outcome not confirmed" : "Category action outcome not confirmed"); return;
      }
      if (expected === "deleted") {
        try { await apiFetch<unknown>(`/api/categories/${encodeURIComponent(categoryId)}`, { token }); await load(); setError("The delete response said deleted, but refreshed details still found the category."); toast.error("Category deletion not confirmed"); }
        catch (cause) { if (cause instanceof ApiError && cause.status === 404) { setAction(null); router.replace("/admin/categories"); toast.success("Category permanently deleted"); } else if (cause instanceof ApiError && cause.status === 401) expire(); else throw cause; }
      } else {
        const refreshed = parseSingle(await apiFetch<unknown>(`/api/categories/${encodeURIComponent(categoryId)}`, { token }));
        const desired = expected === "activated" ? refreshed?.isActive === true : refreshed?.isActive === false;
        if (!desired) throw new Error("Refreshed category details did not confirm the requested status.");
        setState({ status: "ready", category: refreshed! }); setAction(null); toast.success(expected === "activated" ? "Category activated" : "Category deactivated");
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      if (accepted) { await load(); setAction(null); setError("The action returned success, but the persisted outcome could not be confirmed. Try again."); toast.error("Category action outcome not confirmed"); }
      else { setError(cause instanceof Error ? cause.message : "Category action failed."); toast.error("Category action failed", { description: cause instanceof Error ? cause.message : undefined }); }
    } finally { setSaving(false); mutationRef.current = false; }
  }

  if (state.status === "loading") return <section className="mx-auto grid w-full max-w-5xl gap-5"><Skeleton aria-label="Loading category details" className="h-8 w-64" /><Card><CardContent className="grid gap-4 p-6"><Skeleton className="h-48 w-48" /><Skeleton className="h-6 w-72" /><Skeleton className="h-24 w-full" /></CardContent></Card></section>;
  if (state.status === "not-found") return <section className="mx-auto grid w-full max-w-3xl gap-4"><Link href="/admin/categories" className="text-sm underline">Back to categories</Link><div role="status" className="rounded-xl border border-dashed border-border p-8 text-center"><h2 className="font-semibold">Category not found</h2><p className="mt-2 text-sm text-muted-foreground">This category may have been deleted or the ID is invalid.</p></div></section>;
  if (state.status === "error") return <section className="mx-auto grid w-full max-w-3xl gap-4"><Link href="/admin/categories" className="text-sm underline">Back to categories</Link><div role="alert" className="grid gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5"><h2 className="font-semibold">Category unavailable</h2><p className="text-sm text-muted-foreground">{state.message}</p><Button type="button" variant="outline" className="justify-self-start" onClick={() => void load()}>Try again</Button></div></section>;
  const category = state.category;
  const created = dateFormat.format(new Date(category.createdAt)); const updated = dateFormat.format(new Date(category.updatedAt));
  return <section className="mx-auto grid w-full max-w-5xl gap-5"><Link href="/admin/categories" className="text-sm underline underline-offset-4">Back to categories</Link><header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-medium text-primary">Category details</p><h2 className="mt-1 text-2xl font-semibold">{category.name}</h2><p className="mt-1 text-sm text-muted-foreground">Review saved catalog information and availability.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={saving} onClick={() => { setForm(toForm(category)); setError(null); setEditOpen(true); }}>Edit</Button>{category.isActive ? <Button variant="outline" disabled={saving} onClick={() => setAction("deactivate")}>Deactivate</Button> : <Button variant="outline" disabled={saving} onClick={() => void runAction("activate")}>Activate</Button>}<Button variant="destructive" disabled={saving} onClick={() => setAction("delete")}>Delete</Button></div></header>
  {error ? <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{error}<Button type="button" variant="link" className="ml-2" onClick={() => void load()}>Refresh details</Button></div> : null}
  <Card><CardContent className="grid gap-6 p-5 sm:grid-cols-[12rem_1fr] sm:p-7"><img src={category.imageUrl} alt={`${category.name} category`} className="aspect-square w-full rounded-xl object-cover sm:w-48" /><div className="grid content-start gap-4"><div className="flex flex-wrap items-center gap-3"><h3 className="text-xl font-semibold">{category.name}</h3><Badge variant={category.isActive ? "default" : "secondary"}>{category.isActive ? "Active" : "Inactive"}</Badge></div><dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-muted-foreground">Slug</dt><dd className="font-mono">{category.slug}</dd></div><div><dt className="text-muted-foreground">Price per kg</dt><dd>{formatCurrency(category.pricePerKg)} / kg</dd></div><div className="sm:col-span-2"><dt className="text-muted-foreground">Description</dt><dd className="mt-1 whitespace-pre-wrap">{category.description}</dd></div><div><dt className="text-muted-foreground">Created</dt><dd>{created}</dd></div><div><dt className="text-muted-foreground">Updated</dt><dd>{updated}</dd></div></dl></div></CardContent></Card>
  <Dialog.Root open={editOpen} onOpenChange={(open) => { if (!open && !saving && !uploading) { setEditOpen(false); setFile(null); } }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="edit-category-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">Edit category</Dialog.Title><Dialog.Description id="edit-category-description" className="text-sm text-muted-foreground">Only changed category fields will be submitted. Active status is managed separately.</Dialog.Description><form className="grid gap-4" onSubmit={save}><label className="grid gap-2 text-sm font-medium">Name<Input required minLength={2} maxLength={50} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Slug<Input required minLength={2} maxLength={60} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Description<textarea required minLength={10} maxLength={500} className={`${inputClass} min-h-24 py-2`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Price per kg<Input required type="number" min="0.0000001" step="any" value={form.pricePerKg} onChange={(e) => setForm({ ...form, pricePerKg: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Replace category image<Input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={saving || uploading} onChange={(e) => { const selected = e.target.files?.[0] ?? null; setFile(selected); setError(null); }} /></label>{file ? <Button type="button" variant="outline" disabled={saving || uploading} onClick={() => void uploadImage()}>{uploading ? "Uploading…" : "Upload selected image"}</Button> : <p className="text-sm text-muted-foreground">The current image remains unless you upload a replacement.</p>}<img src={form.imageUrl} alt="Category image preview" className="size-20 rounded-lg object-cover" />{error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving || uploading} onClick={() => setEditOpen(false)}>Cancel</Button><Button type="submit" disabled={saving || uploading || Boolean(file)}>{saving ? "Saving…" : "Save changes"}</Button></div></form></Dialog.Content></Dialog.Portal></Dialog.Root>
  <Dialog.Root open={action !== null} onOpenChange={(open) => { if (!open && !saving) setAction(null); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="category-action-description" className="fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">{action === "delete" ? "Delete category?" : action === "deactivate" ? "Deactivate category?" : "Activate category?"}</Dialog.Title><Dialog.Description id="category-action-description" className="text-sm text-muted-foreground">{action === "delete" ? "Referenced categories are preserved as inactive. Unused categories are permanently deleted." : action === "deactivate" ? "This category will become inactive and remain in existing collection records." : "This category will become available for new collection requests."}</Dialog.Description><div className="flex justify-end gap-2"><Button variant="outline" disabled={saving} onClick={() => setAction(null)}>Cancel</Button><Button variant={action === "delete" || action === "deactivate" ? "destructive" : "default"} disabled={saving} onClick={() => action && void runAction(action)}>{saving ? "Working…" : `Confirm ${action ?? "action"}`}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
  </section>;
}
