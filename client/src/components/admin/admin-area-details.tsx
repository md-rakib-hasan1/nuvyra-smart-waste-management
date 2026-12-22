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
type FormState = { name: string; city: string; description: string };
type PageState = { status: "loading" } | { status: "ready"; area: Area } | { status: "not-found" } | { status: "error"; message: string };
const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(Date.parse(value)); }
function parseArea(value: unknown): Area | null {
  if (!isRecord(value) || typeof value._id !== "string" || !value._id || typeof value.name !== "string" || typeof value.city !== "string" || typeof value.description !== "string" || typeof value.isActive !== "boolean" || !isDate(value.createdAt) || !isDate(value.updatedAt)) return null;
  return { id: value._id, name: value.name, city: value.city, description: value.description, isActive: value.isActive, createdAt: value.createdAt, updatedAt: value.updatedAt };
}
function parseSingle(value: unknown): Area | null { return isRecord(value) && value.success === true ? parseArea(value.data) : null; }
function sameObjectId(left: string | undefined, right: string): boolean { return typeof left === "string" && left.toLowerCase() === right.toLowerCase(); }
function acceptedResponseError(error: unknown) { return error instanceof ApiError && error.status >= 200 && error.status < 300; }
function toForm(area: Area): FormState { return { name: area.name, city: area.city, description: area.description }; }
function validateForm(form: FormState): string | null {
  if (form.name.trim().length < 1 || form.name.trim().length > 100) return "Name must be 1 to 100 characters.";
  if (form.city.trim().length < 1 || form.city.trim().length > 100) return "City must be 1 to 100 characters.";
  if (form.description.trim().length > 500) return "Description must be 500 characters or fewer.";
  return null;
}

export function AdminAreaDetails({ areaId }: { areaId: string }) {
  const router = useRouter();
  const [state, setState] = useState<PageState>({ status: "loading" });
  const [editOpen, setEditOpen] = useState(false);
  const [action, setAction] = useState<"activate" | "deactivate" | "delete" | null>(null);
  const [form, setForm] = useState<FormState>({ name: "", city: "", description: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sequenceRef = useRef(0);
  const mutationRef = useRef(false);
  const expiredRef = useRef(false);
  const expire = useCallback(() => { if (expiredRef.current) return; expiredRef.current = true; clearAuthToken(); router.replace("/login"); }, [router]);

  const load = useCallback(async () => {
    const sequence = ++sequenceRef.current; setState({ status: "loading" }); setError(null);
    const token = getAuthToken(); if (!token) { expire(); return false; }
    try {
      const data = await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(areaId)}`, { token });
      if (sequence !== sequenceRef.current) return false;
      const area = parseSingle(data);
      if (!area || !sameObjectId(area.id, areaId)) { setState({ status: "error", message: "The collection area response was not in the expected format." }); return false; }
      setState({ status: "ready", area }); return true;
    } catch (cause) {
      if (sequence !== sequenceRef.current) return false;
      if (cause instanceof ApiError && cause.status === 401) { expire(); return false; }
      if (cause instanceof ApiError && cause.status === 404) { setState({ status: "not-found" }); return false; }
      setState({ status: "error", message: cause instanceof Error ? cause.message : "Collection area details could not be loaded." }); return false;
    }
  }, [areaId, expire]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void load(); }); return () => { active = false; sequenceRef.current += 1; }; }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (mutationRef.current || state.status !== "ready") return;
    const issue = validateForm(form); if (issue) { setError(issue); return; }
    const original = state.area; const body: Record<string, string> = {};
    if (form.name.trim() !== original.name) body.name = form.name.trim();
    if (form.city.trim() !== original.city) body.city = form.city.trim();
    if (form.description.trim() !== original.description) body.description = form.description.trim();
    if (Object.keys(body).length === 0) { setEditOpen(false); return; }
    const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setSaving(true); setError(null); let accepted = false; let returned: Area | null = null;
    try {
      try { returned = parseSingle(await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(areaId)}`, { method: "PATCH", token, body })); accepted = true; }
      catch (cause) { if (acceptedResponseError(cause)) accepted = true; else throw cause; }
      const responseVerified = sameObjectId(returned?.id, areaId) && Object.entries(body).every(([key, value]) => returned?.[key as keyof Area] === value);
      if (!accepted || !responseVerified) throw new Error("The update response did not confirm the requested area fields.");
      const refreshed = parseSingle(await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(areaId)}`, { token }));
      const persisted = sameObjectId(refreshed?.id, areaId) && Object.entries(body).every(([key, value]) => refreshed?.[key as keyof Area] === value);
      if (!refreshed) { setState({ status: "error", message: "The update succeeded, but refreshed area details could not be loaded. Try again." }); setError("The update succeeded, but refreshed area details could not be loaded. Try again."); toast.error("Collection area updated; refresh incomplete"); }
      else if (!persisted) { setState({ status: "ready", area: refreshed }); setError("The update succeeded, but refreshed details did not confirm the requested values. Try again."); toast.error("Collection area update not confirmed"); }
      else { setState({ status: "ready", area: refreshed }); setEditOpen(false); toast.success("Collection area updated"); }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      if (accepted) { await load(); setError("The update returned success, but its persisted result could not be confirmed. Try again."); toast.error("Collection area update outcome not confirmed"); }
      else { setError(cause instanceof Error ? cause.message : "Collection area could not be updated."); toast.error("Collection area update failed", { description: cause instanceof Error ? cause.message : undefined }); }
    } finally { setSaving(false); mutationRef.current = false; }
  }

  async function runAction(kind: "activate" | "deactivate" | "delete") {
    if (mutationRef.current || state.status !== "ready") return;
    const token = getAuthToken(); if (!token) { expire(); return; }
    mutationRef.current = true; setSaving(true); setError(null); let accepted = false; let response: unknown;
    try {
      const path = `/api/collection-areas/${encodeURIComponent(areaId)}${kind === "delete" ? "" : `/${kind}`}`;
      try { response = await apiFetch<unknown>(path, { method: kind === "delete" ? "DELETE" : "PATCH", token }); accepted = true; }
      catch (cause) { if (acceptedResponseError(cause)) accepted = true; else throw cause; }
      let outcome: "deleted" | "deactivated" | "activated" | null = null;
      if (kind === "delete" && isRecord(response) && response.success === true && isRecord(response.data) && (response.data.action === "deleted" || response.data.action === "deactivated")) {
        const returnedArea = parseArea(response.data.area); if (sameObjectId(returnedArea?.id, areaId)) outcome = response.data.action;
      }
      const returnedArea = parseSingle(response);
      if (kind === "activate" && sameObjectId(returnedArea?.id, areaId) && returnedArea?.isActive === true) outcome = "activated";
      if (kind === "deactivate" && sameObjectId(returnedArea?.id, areaId) && returnedArea?.isActive === false) outcome = "deactivated";
      if (!accepted) throw new Error("The collection area request failed.");
      if (!outcome) {
        await load(); setAction(null);
        const message = kind === "delete" ? "The DELETE request returned success, but its final outcome could not be confirmed. The area may have been deleted or deactivated. Try again to refresh." : "The request returned success, but the area state could not be confirmed. Try again to refresh.";
        setState({ status: "error", message }); toast.error(kind === "delete" ? "Delete outcome not confirmed" : "Collection area action outcome not confirmed"); return;
      }
      if (outcome === "deleted") {
        try { await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(areaId)}`, { token }); setError("The delete response said deleted, but refreshed details still found the area. Try again."); toast.error("Collection area deletion not confirmed"); }
        catch (cause) { if (cause instanceof ApiError && cause.status === 404) { setAction(null); router.replace("/admin/areas"); toast.success("Collection area permanently deleted"); } else if (cause instanceof ApiError && cause.status === 401) expire(); else throw cause; }
      } else {
        const refreshed = parseSingle(await apiFetch<unknown>(`/api/collection-areas/${encodeURIComponent(areaId)}`, { token }));
        const desired = outcome === "activated" ? refreshed?.isActive === true : refreshed?.isActive === false;
        if (!sameObjectId(refreshed?.id, areaId) || !desired || !refreshed) throw new Error("Refreshed collection area details did not confirm the requested state.");
        setState({ status: "ready", area: refreshed }); setAction(null); toast.success(outcome === "activated" ? "Collection area activated" : "Collection area deactivated");
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expire(); return; }
      if (accepted) { await load(); setAction(null); setError("The action returned success, but the persisted outcome could not be confirmed. Try again."); toast.error("Collection area action outcome not confirmed"); }
      else { setError(cause instanceof Error ? cause.message : "Collection area action failed."); toast.error("Collection area action failed", { description: cause instanceof Error ? cause.message : undefined }); }
    } finally { setSaving(false); mutationRef.current = false; }
  }

  if (state.status === "loading") return <section className="mx-auto grid w-full max-w-5xl gap-5"><Skeleton aria-label="Loading collection area details" className="h-8 w-64" /><Card><CardContent className="grid gap-4 p-6"><Skeleton className="h-6 w-72" /><Skeleton className="h-24 w-full" /></CardContent></Card></section>;
  if (state.status === "not-found") return <section className="mx-auto grid w-full max-w-3xl gap-4"><Link href="/admin/areas" className="text-sm underline">Back to collection areas</Link><div role="status" className="rounded-xl border border-dashed border-border p-8 text-center"><h2 className="font-semibold">Collection area not found</h2><p className="mt-2 text-sm text-muted-foreground">The ID may be invalid or the unused area may have been deleted.</p></div></section>;
  if (state.status === "error") return <section className="mx-auto grid w-full max-w-3xl gap-4"><Link href="/admin/areas" className="text-sm underline">Back to collection areas</Link><div role="alert" className="grid gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5"><h2 className="font-semibold">Collection area unavailable</h2><p className="text-sm text-muted-foreground">{state.message}</p><Button type="button" variant="outline" className="justify-self-start" onClick={() => void load()}>Try again</Button></div></section>;
  const area = state.area;
  return <section className="mx-auto grid w-full max-w-5xl gap-5"><Link href="/admin/areas" className="text-sm underline underline-offset-4">Back to collection areas</Link><header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-medium text-primary">Collection area details</p><h2 className="mt-1 text-2xl font-semibold">{area.name}</h2><p className="mt-1 text-sm text-muted-foreground">Review the saved service area information.</p></div><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => { setForm(toForm(area)); setError(null); setEditOpen(true); }}>Edit</Button>{area.isActive ? <Button type="button" variant="outline" disabled={saving} onClick={() => setAction("deactivate")}>Deactivate</Button> : <Button type="button" variant="outline" disabled={saving} onClick={() => void runAction("activate")}>Activate</Button>}<Button type="button" variant="destructive" disabled={saving} onClick={() => setAction("delete")}>Delete</Button></div></header>
  {error ? <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{error}<Button type="button" variant="link" className="ml-2" onClick={() => void load()}>Refresh details</Button></div> : null}
  <Card><CardContent className="grid gap-5 p-5 sm:p-7"><div className="flex flex-wrap items-center gap-3"><h3 className="text-xl font-semibold">{area.name}</h3><Badge variant={area.isActive ? "default" : "secondary"}>{area.isActive ? "Active" : "Inactive"}</Badge></div><dl className="grid gap-4 text-sm sm:grid-cols-2"><div><dt className="text-muted-foreground">City</dt><dd className="mt-1">{area.city}</dd></div><div><dt className="text-muted-foreground">Created</dt><dd className="mt-1">{dateFormat.format(new Date(area.createdAt))}</dd></div><div className="sm:col-span-2"><dt className="text-muted-foreground">Description</dt><dd className="mt-1 whitespace-pre-wrap">{area.description || "No description"}</dd></div><div><dt className="text-muted-foreground">Updated</dt><dd className="mt-1">{dateFormat.format(new Date(area.updatedAt))}</dd></div></dl></CardContent></Card>
  <Dialog.Root open={editOpen} onOpenChange={(open) => { if (!open && !saving) setEditOpen(false); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="edit-area-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">Edit collection area</Dialog.Title><Dialog.Description id="edit-area-description" className="text-sm text-muted-foreground">Only changed name, city and description fields will be submitted. Active status is managed separately.</Dialog.Description><form className="grid gap-4" onSubmit={save}><label className="grid gap-2 text-sm font-medium">Name<Input required minLength={1} maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">City<Input required minLength={1} maxLength={100} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label><label className="grid gap-2 text-sm font-medium">Description (optional)<textarea maxLength={500} className={`${inputClass} min-h-24 py-2`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>{error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => setEditOpen(false)}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button></div></form></Dialog.Content></Dialog.Portal></Dialog.Root>
  <Dialog.Root open={action !== null} onOpenChange={(open) => { if (!open && !saving) setAction(null); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="area-action-description" className="fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">{action === "delete" ? "Delete collection area?" : action === "deactivate" ? "Deactivate collection area?" : "Activate collection area?"}</Dialog.Title><Dialog.Description id="area-action-description" className="text-sm text-muted-foreground">{action === "delete" ? "Referenced areas are preserved and deactivated so historical requests retain their area reference and saved city. Unused areas are permanently deleted." : action === "deactivate" ? "This area will become unavailable for new customer requests. Existing requests remain preserved." : "This area will become available for new customer requests."}</Dialog.Description><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => setAction(null)}>Cancel</Button><Button type="button" variant={action === "delete" || action === "deactivate" ? "destructive" : "default"} disabled={saving} onClick={() => action && void runAction(action)}>{saving ? "Working…" : `Confirm ${action ?? "action"}`}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
  </section>;
}
