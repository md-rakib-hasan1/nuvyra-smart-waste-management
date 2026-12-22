"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

const REQUEST_STATUSES = [
  "REQUESTED", "APPROVED", "SCHEDULED", "COLLECTED", "REJECTED", "AWAITING_PAYMENT", "PAID", "COMPLETED",
] as const;
type RequestStatus = (typeof REQUEST_STATUSES)[number];
type ProcessingStatus = "PENDING" | "PROCESSED";

interface SavedRecycling {
  recyclableWeightKg: number;
  nonRecyclableWeightKg: number;
  processingNotes?: string;
  processingStatus: ProcessingStatus;
}

interface RecyclingCategory {
  id: string;
  name: string;
  actualCollectedWeightKg: number;
  recycling?: SavedRecycling;
}

interface RecyclingRequest {
  id: string;
  requestNumber: string;
  customerName: string;
  pickupAddress: string;
  collectionAreaCity: string;
  collectionAreaName: string | null;
  collectionDate?: string;
  status: RequestStatus;
  categories: RecyclingCategory[];
}

interface CategoryFormValues {
  recyclableWeightKg: string;
  nonRecyclableWeightKg: string;
  processingNotes: string;
}

type PendingAction = "record" | "complete" | `process:${string}` | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseRecycling(value: unknown): SavedRecycling | null {
  if (!isRecord(value)) return null;
  const { recyclableWeightKg, nonRecyclableWeightKg, processingNotes, processingStatus } = value;
  if (
    typeof recyclableWeightKg !== "number" || !Number.isFinite(recyclableWeightKg) || recyclableWeightKg < 0 ||
    typeof nonRecyclableWeightKg !== "number" || !Number.isFinite(nonRecyclableWeightKg) || nonRecyclableWeightKg < 0 ||
    (processingNotes !== undefined && typeof processingNotes !== "string") ||
    (processingStatus !== "PENDING" && processingStatus !== "PROCESSED")
  ) return null;
  return {
    recyclableWeightKg,
    nonRecyclableWeightKg,
    ...(typeof processingNotes === "string" ? { processingNotes } : {}),
    processingStatus,
  };
}

function parseRequest(value: unknown): RecyclingRequest | null {
  if (!isRecord(value) || !isRecord(value.data) || value.success !== true) return null;
  const data = value.data;
  if (
    typeof data._id !== "string" || !data._id.trim() ||
    typeof data.requestNumber !== "string" || !data.requestNumber.trim() ||
    typeof data.customerName !== "string" || !data.customerName.trim() ||
    typeof data.pickupAddress !== "string" ||
    typeof data.collectionAreaCity !== "string" ||
    typeof data.status !== "string" || !REQUEST_STATUSES.includes(data.status as RequestStatus) ||
    !Array.isArray(data.wasteCategories) || data.wasteCategories.length === 0 ||
    (data.collectionDate !== undefined && data.collectionDate !== null && (typeof data.collectionDate !== "string" || Number.isNaN(Date.parse(data.collectionDate))))
  ) return null;

  let collectionAreaName: string | null = null;
  if (isRecord(data.collectionAreaId) && typeof data.collectionAreaId.name === "string") {
    collectionAreaName = data.collectionAreaId.name;
  }

  const categories: RecyclingCategory[] = [];
  const seenIds = new Set<string>();
  for (const entry of data.wasteCategories) {
    if (
      !isRecord(entry) || !isRecord(entry.categoryId) ||
      typeof entry.categoryId.name !== "string" || !entry.categoryId.name.trim() ||
      typeof entry.actualCollectedWeightKg !== "number" || !Number.isFinite(entry.actualCollectedWeightKg) || entry.actualCollectedWeightKg < 0
    ) return null;
    const id = typeof entry.categoryId._id === "string" ? entry.categoryId._id : entry.categoryId.id;
    if (typeof id !== "string" || !/^[\da-fA-F]{24}$/.test(id) || seenIds.has(id.toLowerCase())) return null;
    seenIds.add(id.toLowerCase());
    let recycling: SavedRecycling | undefined;
    if (entry.recycling !== undefined) {
      const parsed = parseRecycling(entry.recycling);
      if (!parsed) return null;
      recycling = parsed;
    }
    categories.push({
      id,
      name: entry.categoryId.name.trim(),
      actualCollectedWeightKg: entry.actualCollectedWeightKg,
      ...(recycling ? { recycling } : {}),
    });
  }

  return {
    id: data._id,
    requestNumber: data.requestNumber.trim(),
    customerName: data.customerName.trim(),
    pickupAddress: data.pickupAddress,
    collectionAreaCity: data.collectionAreaCity,
    collectionAreaName,
    ...(typeof data.collectionDate === "string" ? { collectionDate: data.collectionDate } : {}),
    status: data.status as RequestStatus,
    categories,
  };
}

function decimalParts(value: number): { units: bigint; scale: number } {
  const [coefficient, exponentText] = value.toString().toLowerCase().split("e");
  const [whole, fraction = ""] = (coefficient ?? "0").split(".");
  let units = BigInt(`${whole}${fraction}`);
  let scale = fraction.length - Number(exponentText ?? 0);
  if (scale < 0) {
    units *= BigInt(10) ** BigInt(-scale);
    scale = 0;
  }
  return { units, scale };
}

function weightsReconcile(recyclable: number, nonRecyclable: number, actual: number): boolean {
  const values = [decimalParts(recyclable), decimalParts(nonRecyclable), decimalParts(actual)] as const;
  const scale = Math.max(...values.map((value) => value.scale));
  const multiplier = (valueScale: number) => BigInt(10) ** BigInt(scale - valueScale);
  return values[0].units * multiplier(values[0].scale) + values[1].units * multiplier(values[1].scale) === values[2].units * multiplier(values[2].scale);
}

function formatStatus(status: string): string {
  return status.split("_").map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(" ");
}

const dateFormatter = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

function formatWeight(value: number): string {
  return `${value.toString()} kg`;
}

function formatDate(value?: string): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : dateFormatter.format(date);
}

function DetailSkeleton() {
  return <div role="status" aria-live="polite" className="grid gap-4"><span className="sr-only">Loading recycling details...</span><Skeleton className="h-8 w-64" /><Skeleton className="h-40 w-full rounded-xl" /><Skeleton className="h-56 w-full rounded-xl" /></div>;
}

export function OperatorRecyclingDetails({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [request, setRequest] = useState<RecyclingRequest | null>(null);
  const [formValues, setFormValues] = useState<Record<string, CategoryFormValues>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [invalidId, setInvalidId] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [completionOpen, setCompletionOpen] = useState(false);
  const inFlightRef = useRef(false);
  const expiredRef = useRef(false);

  const unauthorized = useCallback(() => {
    if (expiredRef.current) return;
    expiredRef.current = true;
    clearAuthToken();
    toast.error("Session expired", { description: "Please sign in again." });
    router.replace("/login");
  }, [router]);

  const loadRequest = useCallback(async (): Promise<RecyclingRequest | null> => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    setInvalidId(false);
    if (!/^[\da-fA-F]{24}$/.test(requestId)) {
      setInvalidId(true);
      setLoading(false);
      return null;
    }
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      setLoading(false);
      return null;
    }
    try {
      const response = await apiFetch<unknown>(`/api/collection-requests/assigned/${encodeURIComponent(requestId)}`, { token });
      const parsed = parseRequest(response);
      if (!parsed) throw new Error("We received an unexpected recycling detail response.");
      setRequest(parsed);
      setFormValues(Object.fromEntries(parsed.categories.map((category) => [
        category.id,
        {
          recyclableWeightKg: category.recycling ? String(category.recycling.recyclableWeightKg) : "",
          nonRecyclableWeightKg: category.recycling ? String(category.recycling.nonRecyclableWeightKg) : "",
          processingNotes: category.recycling?.processingNotes ?? "",
        },
      ])));
      return parsed;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) unauthorized();
      else if (cause instanceof ApiError && cause.status === 404) setNotFound(true);
      else if (cause instanceof ApiError && cause.status === 400) setInvalidId(true);
      else setError(cause instanceof Error ? cause.message : "Could not load recycling details.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [requestId, router, unauthorized]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void loadRequest(); });
    return () => cancelAnimationFrame(frame);
  }, [loadRequest]);

  async function runMutation(
    path: string,
    body: unknown,
    action: Exclude<PendingAction, null>,
    verifyPersisted: (fresh: RecyclingRequest | null) => boolean,
    successMessage: string,
    verificationError: string,
  ): Promise<void> {
    if (inFlightRef.current) return;
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }
    inFlightRef.current = true;
    setPendingAction(action);
    try {
      const response = await apiFetch<unknown>(path, { method: "PATCH", token, body });
      if (!isRecord(response) || response.success !== true) throw new Error("The server returned an unexpected response.");
      const refreshed = await loadRequest();
      if (verifyPersisted(refreshed)) toast.success(successMessage);
      else toast.error(verificationError);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        unauthorized();
      } else if (cause instanceof ApiError && cause.status === 404) {
        toast.error("Assigned request unavailable", { description: "This request is no longer available to your account." });
        await loadRequest();
      } else if (cause instanceof ApiError && cause.status === 409) {
        toast.error("Request state changed", { description: cause.message || "The request is no longer eligible for this action. The latest saved state has been loaded." });
        await loadRequest();
      } else {
        toast.error("Recycling update failed", { description: cause instanceof Error ? cause.message : "Please try again." });
      }
    } finally {
      inFlightRef.current = false;
      setPendingAction(null);
    }
  }

  async function recordRecycling(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!request || request.status !== "PAID" || request.categories.some((category) => category.recycling)) return;
    const wasteCategories: Array<{ categoryId: string; recyclableWeightKg: number; nonRecyclableWeightKg: number; processingNotes?: string }> = [];
    for (const category of request.categories) {
      const values = formValues[category.id];
      const recyclableWeightKg = values?.recyclableWeightKg.trim() ? Number(values.recyclableWeightKg) : Number.NaN;
      const nonRecyclableWeightKg = values?.nonRecyclableWeightKg.trim() ? Number(values.nonRecyclableWeightKg) : Number.NaN;
      if (!Number.isFinite(recyclableWeightKg) || recyclableWeightKg < 0 || !Number.isFinite(nonRecyclableWeightKg) || nonRecyclableWeightKg < 0) {
        toast.error("Enter both weights", { description: `Provide valid non-negative weights for ${category.name}.` });
        return;
      }
      if (!weightsReconcile(recyclableWeightKg, nonRecyclableWeightKg, category.actualCollectedWeightKg)) {
        toast.error("Weights do not reconcile", { description: `Recyclable and non-recyclable weights for ${category.name} must exactly equal its actual collected weight.` });
        return;
      }
      const notes = values.processingNotes.trim();
      if (notes.length > 1000) {
        toast.error("Processing notes are too long", { description: "Notes must be 1000 characters or fewer." });
        return;
      }
      wasteCategories.push({
        categoryId: category.id,
        recyclableWeightKg,
        nonRecyclableWeightKg,
        ...(notes ? { processingNotes: notes } : {}),
      });
    }

    await runMutation(
      `/api/collection-requests/assigned/${encodeURIComponent(requestId)}/recycling`,
      { wasteCategories },
      "record",
      (fresh) => fresh?.status === "PAID" && fresh.categories.every((category, index) => {
        const submitted = wasteCategories[index];
        return category.recycling?.processingStatus === "PENDING" &&
          category.recycling.recyclableWeightKg === submitted?.recyclableWeightKg &&
          category.recycling.nonRecyclableWeightKg === submitted?.nonRecyclableWeightKg;
      }),
      "Recycling details recorded",
      "Could not verify saved recycling details. Retry loading the request to confirm persisted values.",
    );
  }

  async function processCategory(category: RecyclingCategory) {
    if (request?.status !== "PAID" || category.recycling?.processingStatus !== "PENDING") return;
    await runMutation(
      `/api/collection-requests/assigned/${encodeURIComponent(requestId)}/recycling/${encodeURIComponent(category.id)}/process`,
      {},
      `process:${category.id}`,
      (fresh) => fresh?.status === "PAID" && fresh.categories.find((item) => item.id === category.id)?.recycling?.processingStatus === "PROCESSED",
      `${category.name} marked processed`,
      "Could not verify processing status. Retry loading the request to confirm the saved status.",
    );
  }

  async function completeRequest() {
    if (!request || request.status !== "PAID" || request.categories.length === 0 || request.categories.some((category) => category.recycling?.processingStatus !== "PROCESSED")) return;
    setCompletionOpen(false);
    await runMutation(
      `/api/collection-requests/assigned/${encodeURIComponent(requestId)}/complete`,
      {},
      "complete",
      (fresh) => fresh?.status === "COMPLETED",
      "Recycling completed",
      "Completion could not be verified. Retry loading the request to confirm its saved status.",
    );
  }

  if (loading) return <DetailSkeleton />;
  if (invalidId) return <section role="alert" className="rounded-xl border border-border bg-card p-6"><h2 className="font-semibold">Invalid request ID</h2><p className="mt-2 text-sm text-muted-foreground">The recycling request link is not valid.</p><Button asChild variant="outline" className="mt-4"><Link href="/operator/recycling">Back to recycling queue</Link></Button></section>;
  if (notFound) return <section role="status" className="rounded-xl border border-border bg-card p-6"><h2 className="font-semibold">Assigned request not found</h2><p className="mt-2 text-sm text-muted-foreground">This request may not exist or may not be assigned to your account.</p><Button asChild variant="outline" className="mt-4"><Link href="/operator/recycling">Back to recycling queue</Link></Button></section>;
  if (error || !request) return <section role="alert" className="rounded-xl border border-border bg-card p-6"><h2 className="font-semibold">We could not load recycling details</h2><p className="mt-2 text-sm text-muted-foreground">{error ?? "Please try again."}</p><Button type="button" variant="outline" className="mt-4" onClick={() => void loadRequest()}>Try again</Button></section>;

  const isPaid = request.status === "PAID";
  const hasAnyRecycling = request.categories.some((category) => category.recycling !== undefined);
  const hasAllRecycling = request.categories.every((category) => category.recycling !== undefined);
  const canComplete = isPaid && request.categories.length > 0 && request.categories.every((category) => category.recycling?.processingStatus === "PROCESSED");
  const canRecord = isPaid && !hasAnyRecycling;

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="font-mono text-sm text-muted-foreground">{request.requestNumber}</p><h2 className="mt-1 text-2xl font-semibold">Waste sorting & recycling</h2></div>
        <Badge variant={request.status === "COMPLETED" ? "default" : request.status === "PAID" ? "secondary" : "outline"}>{formatStatus(request.status)}</Badge>
      </div>

      <Card><CardHeader><CardTitle>Collection details</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
        <div><p className="text-xs font-medium text-muted-foreground">Customer</p><p className="mt-1 text-sm">{request.customerName}</p></div>
        <div><p className="text-xs font-medium text-muted-foreground">Collection date</p><p className="mt-1 text-sm">{formatDate(request.collectionDate)}</p></div>
        <div><p className="text-xs font-medium text-muted-foreground">Pickup address</p><p className="mt-1 break-words text-sm">{request.pickupAddress}</p></div>
        <div><p className="text-xs font-medium text-muted-foreground">Collection area</p><p className="mt-1 text-sm">{[request.collectionAreaName, request.collectionAreaCity].filter(Boolean).join(", ") || "Not available"}</p></div>
      </CardContent></Card>

      {!isPaid && request.status !== "COMPLETED" ? <div role="status" className="rounded-xl border border-border bg-muted/40 p-4 text-sm">Recycling actions are available only while this request has PAID status.</div> : null}
      {hasAnyRecycling && !hasAllRecycling ? <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">The persisted request contains incomplete recycling records. Editing is disabled because the backend accepts recycling details only once.</div> : null}

      <Card><CardHeader><CardTitle>Category recycling records</CardTitle><p className="text-sm text-muted-foreground">Recyclable and non-recyclable weights must exactly equal each category&apos;s actual collected weight.</p></CardHeader><CardContent className="grid gap-4">
        {canRecord ? (
          <form className="grid gap-4" onSubmit={(event) => void recordRecycling(event)}>
            <p className="text-sm text-muted-foreground">No recycling values are saved yet. Enter both weights for every category before saving.</p>
            {request.categories.map((category) => {
              const values = formValues[category.id] ?? { recyclableWeightKg: "", nonRecyclableWeightKg: "", processingNotes: "" };
              return <section key={category.id} className="grid gap-3 rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-medium">{category.name}</h3><Badge variant="outline">{formatWeight(category.actualCollectedWeightKg)} actual</Badge></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-2"><label htmlFor={`recyclable-${category.id}`} className="text-sm font-medium">Recyclable weight (kg)</label><Input id={`recyclable-${category.id}`} type="number" min="0" step="any" inputMode="decimal" required value={values.recyclableWeightKg} disabled={pendingAction !== null} onChange={(event) => setFormValues((current) => ({ ...current, [category.id]: { ...values, recyclableWeightKg: event.target.value } }))} /></div>
                  <div className="grid gap-2"><label htmlFor={`non-recyclable-${category.id}`} className="text-sm font-medium">Non-recyclable weight (kg)</label><Input id={`non-recyclable-${category.id}`} type="number" min="0" step="any" inputMode="decimal" required value={values.nonRecyclableWeightKg} disabled={pendingAction !== null} onChange={(event) => setFormValues((current) => ({ ...current, [category.id]: { ...values, nonRecyclableWeightKg: event.target.value } }))} /></div>
                </div>
                <div className="grid gap-2"><label htmlFor={`processing-notes-${category.id}`} className="text-sm font-medium">Processing notes (optional)</label><textarea id={`processing-notes-${category.id}`} rows={2} maxLength={1000} value={values.processingNotes} disabled={pendingAction !== null} onChange={(event) => setFormValues((current) => ({ ...current, [category.id]: { ...values, processingNotes: event.target.value } }))} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:bg-muted" /></div>
              </section>;
            })}
            <Button type="submit" disabled={pendingAction !== null}>{pendingAction === "record" ? "Saving recycling details..." : "Save recycling details"}</Button>
          </form>
        ) : (
          <div className="grid gap-3">
            {request.categories.map((category) => (
              <section key={category.id} className="grid gap-3 rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-medium">{category.name}</h3><Badge variant="outline">{formatWeight(category.actualCollectedWeightKg)} actual</Badge></div>
                {category.recycling ? <>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div><dt className="text-xs font-medium text-muted-foreground">Recyclable weight</dt><dd className="mt-1 text-sm">{formatWeight(category.recycling.recyclableWeightKg)}</dd></div>
                    <div><dt className="text-xs font-medium text-muted-foreground">Non-recyclable weight</dt><dd className="mt-1 text-sm">{formatWeight(category.recycling.nonRecyclableWeightKg)}</dd></div>
                    <div><dt className="text-xs font-medium text-muted-foreground">Processing status</dt><dd className="mt-1"><Badge variant={category.recycling.processingStatus === "PROCESSED" ? "default" : "secondary"}>{category.recycling.processingStatus}</Badge></dd></div>
                    {category.recycling.processingNotes ? <div className="sm:col-span-2"><dt className="text-xs font-medium text-muted-foreground">Processing notes</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{category.recycling.processingNotes}</dd></div> : null}
                  </dl>
                  {isPaid && category.recycling.processingStatus === "PENDING" ? <Button type="button" className="justify-self-start" disabled={pendingAction !== null} onClick={() => void processCategory(category)}>{pendingAction === `process:${category.id}` ? "Processing..." : "Mark category processed"}</Button> : null}
                </> : <p className="text-sm text-muted-foreground">Recycling details not recorded.</p>}
              </section>
            ))}
            {canComplete ? <Dialog.Root open={completionOpen} onOpenChange={(open) => pendingAction === null && setCompletionOpen(open)}>
              <Dialog.Trigger asChild><Button type="button" className="justify-self-start" disabled={pendingAction !== null}>Complete recycling</Button></Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
                <Dialog.Content aria-describedby="complete-recycling-description" className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-background p-6 shadow-xl">
                  <Dialog.Title className="text-lg font-semibold">Complete this recycling request?</Dialog.Title>
                  <Dialog.Description id="complete-recycling-description" className="mt-2 text-sm text-muted-foreground">All categories are persisted as processed. Confirm to complete {request.requestNumber}.</Dialog.Description>
                  <div className="mt-6 flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setCompletionOpen(false)}>Cancel</Button><Button type="button" onClick={() => void completeRequest()}>Confirm completion</Button></div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root> : null}
          </div>
        )}
      </CardContent></Card>

      <div className="flex flex-wrap gap-3"><Button asChild variant="outline"><Link href="/operator/recycling">Back to recycling queue</Link></Button><Button asChild variant="outline"><Link href={`/operator/requests/${request.id}`}>Open assigned request details</Link></Button></div>
    </div>
  );
}
