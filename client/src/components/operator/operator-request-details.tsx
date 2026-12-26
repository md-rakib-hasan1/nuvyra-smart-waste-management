"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import { formatCurrency } from "@/lib/format-currency";

interface RequestCategory {
  id: string;
  name: string;
  estimatedWeightKg: number;
  actualCollectedWeightKg?: number;
  description?: string;
  imageReference?: string;
}

interface OperatorRequest {
  id: string;
  requestNumber: string;
  customerName: string;
  categories: RequestCategory[];
  collectionAreaCity: string;
  collectionAreaName: string | null;
  pickupAddress: string;
  preferredPickupDate: string;
  preferredTimeSlot: string;
  confirmedPickupDate?: string;
  confirmedPickupTimeSlot?: string;
  collectionProofImageReference?: string;
  collectionNotes?: string;
  collectionDate?: string;
  finalCollectionFee?: number;
  additionalInstructions?: string;
  status: string;
}

type ActionKind = "schedule" | "collect" | "fee";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function validOptionalText(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

function parseOperatorRequest(value: unknown): OperatorRequest | null {
  if (!isRecord(value) || value.success !== true || !isRecord(value.data)) return null;
  const data = value.data;
  const area = data.collectionAreaId;
  if (
    typeof data._id !== "string" || !data._id.trim() ||
    typeof data.requestNumber !== "string" || !data.requestNumber.trim() ||
    typeof data.customerName !== "string" || !data.customerName.trim() ||
    typeof data.collectionAreaCity !== "string" ||
    typeof data.pickupAddress !== "string" ||
    typeof data.preferredPickupDate !== "string" || Number.isNaN(Date.parse(data.preferredPickupDate)) ||
    typeof data.preferredTimeSlot !== "string" ||
    typeof data.status !== "string" ||
    !Array.isArray(data.wasteCategories) || data.wasteCategories.length === 0 ||
    !validOptionalText(data.confirmedPickupTimeSlot) ||
    !validOptionalText(data.collectionProofImageReference) ||
    !validOptionalText(data.collectionNotes) ||
    !validOptionalText(data.additionalInstructions) ||
    (data.confirmedPickupDate !== undefined && (typeof data.confirmedPickupDate !== "string" || Number.isNaN(Date.parse(data.confirmedPickupDate)))) ||
    (data.collectionDate !== undefined && (typeof data.collectionDate !== "string" || Number.isNaN(Date.parse(data.collectionDate)))) ||
    (data.finalCollectionFee !== undefined && (typeof data.finalCollectionFee !== "number" || !Number.isFinite(data.finalCollectionFee) || data.finalCollectionFee < 0))
  ) return null;

  let collectionAreaName: string | null = null;
  if (isRecord(area) && typeof area.name === "string") collectionAreaName = area.name;

  const categories: RequestCategory[] = [];
  for (const item of data.wasteCategories) {
    if (
      !isRecord(item) || !isRecord(item.categoryId) ||
      typeof item.categoryId.name !== "string" || !item.categoryId.name.trim() ||
      typeof item.estimatedWeightKg !== "number" || !Number.isFinite(item.estimatedWeightKg) || item.estimatedWeightKg < 0 ||
      (item.actualCollectedWeightKg !== undefined && (typeof item.actualCollectedWeightKg !== "number" || !Number.isFinite(item.actualCollectedWeightKg) || item.actualCollectedWeightKg < 0)) ||
      !validOptionalText(item.description) || !validOptionalText(item.imageReference)
    ) return null;
    const id = typeof item.categoryId._id === "string" ? item.categoryId._id : item.categoryId.id;
    if (typeof id !== "string" || !id.trim()) return null;
    categories.push({
      id,
      name: item.categoryId.name.trim(),
      estimatedWeightKg: item.estimatedWeightKg,
      ...(typeof item.actualCollectedWeightKg === "number" ? { actualCollectedWeightKg: item.actualCollectedWeightKg } : {}),
      ...(typeof item.description === "string" ? { description: item.description } : {}),
      ...(typeof item.imageReference === "string" ? { imageReference: item.imageReference } : {}),
    });
  }

  return {
    id: data._id,
    requestNumber: data.requestNumber.trim(),
    customerName: data.customerName.trim(),
    categories,
    collectionAreaCity: data.collectionAreaCity,
    collectionAreaName,
    pickupAddress: data.pickupAddress,
    preferredPickupDate: data.preferredPickupDate,
    preferredTimeSlot: data.preferredTimeSlot,
    ...(typeof data.confirmedPickupDate === "string" ? { confirmedPickupDate: data.confirmedPickupDate } : {}),
    ...(typeof data.confirmedPickupTimeSlot === "string" ? { confirmedPickupTimeSlot: data.confirmedPickupTimeSlot } : {}),
    ...(typeof data.collectionProofImageReference === "string" ? { collectionProofImageReference: data.collectionProofImageReference } : {}),
    ...(typeof data.collectionNotes === "string" ? { collectionNotes: data.collectionNotes } : {}),
    ...(typeof data.collectionDate === "string" ? { collectionDate: data.collectionDate } : {}),
    ...(typeof data.finalCollectionFee === "number" ? { finalCollectionFee: data.finalCollectionFee } : {}),
    ...(typeof data.additionalInstructions === "string" ? { additionalInstructions: data.additionalInstructions } : {}),
    status: data.status,
  };
}

function formatStatus(status: string): string {
  return status.split("_").map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(" ");
}

const dateFormatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const numberFormatter = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

function formatDate(value?: string): string {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : dateFormatter.format(date);
}

function safeImageUrl(value?: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-xs font-medium text-muted-foreground">{label}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm">{value}</p></div>;
}

function DetailSkeleton() {
  return <div role="status" aria-live="polite" className="grid gap-4"><span className="sr-only">Loading assigned request...</span><Skeleton className="h-8 w-64" /><Skeleton className="h-44 w-full rounded-xl" /><Skeleton className="h-56 w-full rounded-xl" /><Skeleton className="h-40 w-full rounded-xl" /></div>;
}

function uploadErrorMessage(status: number): string {
  if (status === 413) return "Choose an image that is 5 MB or smaller.";
  if (status === 415 || status === 400) return "Choose a valid JPEG, PNG, WebP, or GIF image.";
  return `Image upload failed (${status}). Please try again.`;
}

async function uploadCollectionProof(file: File, requestId: string, token: string): Promise<string> {
  const formData = new FormData();
  formData.append("purpose", "collection-proof");
  formData.append("requestId", requestId);
  formData.append("image", file);
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000";
  const response = await fetch(new URL("/api/uploads/images", apiBaseUrl), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const rawText = await response.text();
  let body: unknown;
  try { body = JSON.parse(rawText); } catch { body = undefined; }
  if (!response.ok) {
    const message = isRecord(body) && typeof body.message === "string" && body.message.trim()
      ? body.message
      : uploadErrorMessage(response.status);
    throw new ApiError(response.status, message);
  }
  if (
    !isRecord(body) || body.success !== true || !isRecord(body.data) ||
    body.data.purpose !== "collection-proof" ||
    typeof body.data.imageUrl !== "string" || !body.data.imageUrl.trim()
  ) throw new ApiError(response.status, "The server returned an unexpected image upload response.");
  return body.data.imageUrl;
}

export function OperatorRequestDetails({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [request, setRequest] = useState<OperatorRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [invalidId, setInvalidId] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState<ActionKind | null>(null);
  const [confirmedDate, setConfirmedDate] = useState("");
  const [confirmedTimeSlot, setConfirmedTimeSlot] = useState("");
  const [collectionDate, setCollectionDate] = useState("");
  const [collectionNotes, setCollectionNotes] = useState("");
  const [actualWeights, setActualWeights] = useState<Record<string, string>>({});
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofImageReference, setProofImageReference] = useState<string | null>(null);
  const actionInFlightRef = useRef(false);
  const expiredRef = useRef(false);

  const handleUnauthorized = useCallback(() => {
    if (expiredRef.current) return;
    expiredRef.current = true;
    clearAuthToken();
    toast.error("Session expired", { description: "Please sign in again." });
    router.replace("/login");
  }, [router]);

  const loadRequest = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    setInvalidId(false);
    if (!/^[\da-fA-F]{24}$/.test(requestId)) {
      setInvalidId(true);
      setLoading(false);
      return;
    }
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }
    try {
      const response = await apiFetch<unknown>(`/api/collection-requests/assigned/${encodeURIComponent(requestId)}`, { token });
      const parsed = parseOperatorRequest(response);
      if (!parsed) throw new Error("We received an unexpected request response.");
      setRequest(parsed);
      setConfirmedDate(parsed.confirmedPickupDate?.slice(0, 10) ?? "");
      setConfirmedTimeSlot(parsed.confirmedPickupTimeSlot ?? "");
      setCollectionDate(parsed.collectionDate?.slice(0, 10) ?? "");
      setCollectionNotes(parsed.collectionNotes ?? "");
      setActualWeights(Object.fromEntries(parsed.categories.map((category) => [
        category.id,
        typeof category.actualCollectedWeightKg === "number" ? String(category.actualCollectedWeightKg) : "",
      ])));
      setProofFile(null);
      setProofImageReference(null);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) handleUnauthorized();
      else if (cause instanceof ApiError && cause.status === 404) setNotFound(true);
      else if (cause instanceof ApiError && cause.status === 400) setInvalidId(true);
      else setError(cause instanceof Error ? cause.message : "Could not load this request.");
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized, requestId, router]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void loadRequest(); });
    return () => cancelAnimationFrame(frame);
  }, [loadRequest]);

  async function runAction(kind: ActionKind, body: Record<string, unknown>, successMessage: string) {
    if (actionInFlightRef.current) return;
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }
    actionInFlightRef.current = true;
    setActionPending(kind);
    setActionError(null);
    try {
      const response = await apiFetch<unknown>(`/api/collection-requests/assigned/${encodeURIComponent(requestId)}/${kind === "fee" ? "final-fee" : kind}`, {
        method: "PATCH",
        token,
        body,
      });
      if (!isRecord(response) || response.success !== true) {
        throw new Error("The server returned an unexpected response. Please refresh and try again.");
      }
      toast.success(successMessage);
      await loadRequest();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        handleUnauthorized();
      } else if (cause instanceof ApiError && cause.status === 409) {
        toast.error("Request status changed", { description: "The latest request status has been loaded. Review it before trying again." });
        await loadRequest();
      } else if (cause instanceof ApiError && cause.status === 404) {
        toast.error("Assigned request unavailable", { description: "This request is no longer available to your account." });
        await loadRequest();
      } else {
        const message = cause instanceof Error ? cause.message : "The request could not be updated. Please try again.";
        setActionError(message);
        toast.error("Request update failed", { description: message });
      }
    } finally {
      actionInFlightRef.current = false;
      setActionPending(null);
    }
  }

  function handleSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmedDate || !confirmedTimeSlot.trim()) {
      setActionError("Enter a confirmed pickup date and time slot.");
      return;
    }
    void runAction("schedule", {
      confirmedPickupDate: confirmedDate,
      confirmedPickupTimeSlot: confirmedTimeSlot.trim(),
    }, "Pickup scheduled");
  }

  async function handleCollect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!request) return;
    if (!collectionDate) {
      setActionError("Enter the collection date.");
      return;
    }
    const wasteCategories: Array<{ categoryId: string; actualCollectedWeightKg: number }> = [];
    for (const category of request.categories) {
      const rawWeight = actualWeights[category.id];
      const weight = rawWeight === undefined || rawWeight.trim() === "" ? Number.NaN : Number(rawWeight);
      if (!Number.isFinite(weight) || weight < 0) {
        setActionError(`Enter a valid non-negative actual weight for ${category.name}.`);
        return;
      }
      wasteCategories.push({ categoryId: category.id, actualCollectedWeightKg: weight });
    }

    if (proofFile && !proofImageReference) {
      const token = getAuthToken();
      if (!token) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      if (actionInFlightRef.current) return;
      actionInFlightRef.current = true;
      setActionPending("collect");
      setActionError(null);
      try {
        const uploadedReference = await uploadCollectionProof(proofFile, requestId, token);
        setProofImageReference(uploadedReference);
        await submitCollection(wasteCategories, collectionDate, collectionNotes, uploadedReference);
      } catch (cause) {
        handleActionFailure(cause);
      } finally {
        actionInFlightRef.current = false;
        setActionPending(null);
      }
      return;
    }
    await submitCollection(wasteCategories, collectionDate, collectionNotes, proofImageReference ?? undefined);
  }

  async function submitCollection(
    wasteCategories: Array<{ categoryId: string; actualCollectedWeightKg: number }>,
    date: string,
    notes: string,
    proofReference?: string,
  ) {
    const body = {
      wasteCategories,
      collectionDate: date,
      ...(notes.trim() ? { collectionNotes: notes.trim() } : {}),
      ...(proofReference ? { collectionProofImageReference: proofReference } : {}),
    };
    if (actionInFlightRef.current) {
      // The proof upload owns the lock; continue its collection request here.
      const token = getAuthToken();
      if (!token) {
        handleUnauthorized();
        return;
      }
      try {
        const response = await apiFetch<unknown>(`/api/collection-requests/assigned/${encodeURIComponent(requestId)}/collect`, { method: "PATCH", token, body });
        if (!isRecord(response) || response.success !== true) throw new Error("The server returned an unexpected response.");
        toast.success("Collection recorded");
        await loadRequest();
      } catch (cause) {
        await handleActionFailure(cause);
      }
      return;
    }
    await runAction("collect", body, "Collection recorded");
  }

  async function handleActionFailure(cause: unknown) {
    if (cause instanceof ApiError && cause.status === 401) {
      handleUnauthorized();
    } else if (cause instanceof ApiError && cause.status === 409) {
      toast.error("Request status changed", { description: "The latest request status has been loaded. Review it before trying again." });
      await loadRequest();
    } else if (cause instanceof ApiError && cause.status === 404) {
      toast.error("Assigned request unavailable", { description: "This request is no longer available to your account." });
      await loadRequest();
    } else {
      const message = cause instanceof Error ? cause.message : "The request could not be updated. Please try again.";
      setActionError(message);
      toast.error("Request update failed", { description: message });
    }
  }

  function handleProofChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setActionError(null);
    setProofImageReference(null);
    if (!file) {
      setProofFile(null);
      return;
    }
    const accepted = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!accepted.includes(file.type)) {
      setProofFile(null);
      setActionError("Choose a JPEG, PNG, WebP, or GIF image.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProofFile(null);
      setActionError("Choose an image that is 5 MB or smaller.");
      event.target.value = "";
      return;
    }
    setProofFile(file);
  }

  if (loading) return <DetailSkeleton />;
  if (invalidId) {
    return <section role="alert" className="rounded-xl border border-border bg-card p-6"><h2 className="font-semibold">Invalid request ID</h2><p className="mt-2 text-sm text-muted-foreground">The request link is not valid.</p><Button asChild variant="outline" className="mt-4"><Link href="/operator/requests">Back to Assigned Requests</Link></Button></section>;
  }
  if (notFound) {
    return <section role="status" className="rounded-xl border border-border bg-card p-6"><h2 className="font-semibold">Assigned request not found</h2><p className="mt-2 text-sm text-muted-foreground">This request may not exist or may not be assigned to your account.</p><Button asChild variant="outline" className="mt-4"><Link href="/operator/requests">Back to Assigned Requests</Link></Button></section>;
  }
  if (error || !request) {
    return <section role="alert" className="rounded-xl border border-border bg-card p-6"><h2 className="font-semibold">We could not load this request</h2><p className="mt-2 text-sm text-muted-foreground">{error ?? "Please try again."}</p><Button variant="outline" className="mt-4" onClick={() => void loadRequest()}>Try again</Button></section>;
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="font-mono text-sm text-muted-foreground">{request.requestNumber}</p><h2 className="mt-1 text-2xl font-semibold">Collection request</h2></div>
        <Badge variant={request.status === "REJECTED" ? "destructive" : request.status === "COMPLETED" ? "default" : "outline"}>{formatStatus(request.status)}</Badge>
      </div>

      <Card>
        <CardHeader><CardTitle>Customer and pickup details</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Info label="Customer" value={request.customerName} />
          <Info label="Pickup address" value={request.pickupAddress} />
          <Info label="Collection area" value={[request.collectionAreaName, request.collectionAreaCity].filter(Boolean).join(", ")} />
          <Info label="Preferred pickup" value={`${formatDate(request.preferredPickupDate)} · ${request.preferredTimeSlot}`} />
          {request.confirmedPickupDate ? <Info label="Confirmed pickup" value={`${formatDate(request.confirmedPickupDate)}${request.confirmedPickupTimeSlot ? ` · ${request.confirmedPickupTimeSlot}` : ""}`} /> : null}
          {request.additionalInstructions ? <Info label="Additional instructions" value={request.additionalInstructions} /> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Waste categories and weights</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          {request.categories.map((category) => (
            <section key={category.id} className="rounded-lg border border-border p-3 sm:p-4">
              <h3 className="font-medium">{category.name}</h3>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                <Info label="Estimated weight" value={`${numberFormatter.format(category.estimatedWeightKg)} kg (estimated)`} />
                <Info label="Actual collected weight" value={typeof category.actualCollectedWeightKg === "number" ? `${numberFormatter.format(category.actualCollectedWeightKg)} kg` : "Not recorded"} />
                {category.description ? <Info label="Category description" value={category.description} /> : null}
                {safeImageUrl(category.imageReference) ? (
                  <div className="grid gap-2 sm:col-span-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Customer waste image
                    </p>
                    <Image
                      src={safeImageUrl(category.imageReference)!}
                      alt={`Waste image for ${category.name}`}
                      width={960}
                      height={640}
                      unoptimized
                      className="max-h-64 w-auto max-w-full rounded-lg border object-contain"
                    />
                  </div>
                ) : null}
              </dl>
            </section>
          ))}
          {request.collectionDate ? <Info label="Collection date" value={formatDate(request.collectionDate)} /> : null}
          {request.collectionNotes ? <Info label="Collection notes" value={request.collectionNotes} /> : null}
          {safeImageUrl(request.collectionProofImageReference) ? (
            <div className="grid gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Collection proof
              </p>
              <Image
                src={safeImageUrl(request.collectionProofImageReference)!}
                alt="Collection proof"
                width={960}
                height={640}
                unoptimized
                className="max-h-72 w-auto max-w-full rounded-lg border object-contain"
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {request.finalCollectionFee !== undefined ? <Card><CardHeader><CardTitle>Final fee</CardTitle></CardHeader><CardContent><Info label="Calculated final fee" value={formatCurrency(request.finalCollectionFee)} /></CardContent></Card> : null}

      {actionError ? <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{actionError}</div> : null}

      {request.status === "APPROVED" ? (
        <Card>
          <CardHeader><CardTitle>Schedule pickup</CardTitle></CardHeader>
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSchedule}>
              <div className="grid gap-2"><label htmlFor="confirmed-pickup-date" className="text-sm font-medium">Confirmed pickup date</label><Input id="confirmed-pickup-date" type="date" required value={confirmedDate} onChange={(event) => setConfirmedDate(event.target.value)} disabled={actionPending !== null} /></div>
              <div className="grid gap-2"><label htmlFor="confirmed-pickup-time" className="text-sm font-medium">Confirmed pickup time slot</label><Input id="confirmed-pickup-time" type="text" maxLength={100} required value={confirmedTimeSlot} onChange={(event) => setConfirmedTimeSlot(event.target.value)} disabled={actionPending !== null} /></div>
              <Button type="submit" className="sm:col-span-2 sm:justify-self-start" disabled={actionPending !== null}>{actionPending === "schedule" ? "Scheduling..." : "Confirm pickup schedule"}</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {request.status === "SCHEDULED" ? (
        <Card>
          <CardHeader><CardTitle>Record collection</CardTitle></CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={(event) => void handleCollect(event)}>
              <fieldset className="grid gap-3" disabled={actionPending !== null}>
                <legend className="mb-1 text-sm font-medium">Actual collected weight by category (kg)</legend>
                {request.categories.map((category) => (
                  <div key={category.id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center">
                    <label htmlFor={`actual-weight-${category.id}`} className="text-sm">{category.name} <span className="text-muted-foreground">(estimated {numberFormatter.format(category.estimatedWeightKg)} kg)</span></label>
                    <Input id={`actual-weight-${category.id}`} type="number" min="0" step="any" required inputMode="decimal" value={actualWeights[category.id] ?? ""} onChange={(event) => setActualWeights((current) => ({ ...current, [category.id]: event.target.value }))} />
                  </div>
                ))}
              </fieldset>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2"><label htmlFor="collection-date" className="text-sm font-medium">Collection date</label><Input id="collection-date" type="date" required value={collectionDate} onChange={(event) => setCollectionDate(event.target.value)} disabled={actionPending !== null} /></div>
                <div className="grid gap-2"><label htmlFor="collection-proof" className="text-sm font-medium">Proof image (optional)</label><Input id="collection-proof" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleProofChange} disabled={actionPending !== null} /><p className="text-xs text-muted-foreground">JPEG, PNG, WebP or GIF; maximum 5 MB.</p>{proofFile ? <div className="flex flex-wrap items-center gap-2 text-xs"><span>{proofFile.name}</span><Button type="button" size="xs" variant="ghost" disabled={actionPending !== null} onClick={() => { setProofFile(null); setProofImageReference(null); }}>Remove</Button></div> : null}</div>
              </div>
              <div className="grid gap-2"><label htmlFor="collection-notes" className="text-sm font-medium">Collection notes (optional)</label><textarea id="collection-notes" rows={3} maxLength={1000} value={collectionNotes} onChange={(event) => setCollectionNotes(event.target.value)} disabled={actionPending !== null} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:bg-muted" /></div>
              <Button type="submit" disabled={actionPending !== null}>{actionPending === "collect" ? (proofFile && !proofImageReference ? "Uploading proof and recording..." : "Recording collection...") : "Record collection"}</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {request.status === "COLLECTED" ? (
        <Card>
          <CardHeader><CardTitle>Calculate final fee</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-sm text-muted-foreground">NUVYRA calculates the fee from the recorded actual category weights and saved unit prices.</p>
            <Button type="button" className="justify-self-start" disabled={actionPending !== null} onClick={() => void runAction("fee", {}, "Final fee calculated")}>
              {actionPending === "fee" ? "Calculating..." : "Calculate final fee"}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-wrap gap-3"><Button asChild variant="outline"><Link href="/operator/requests">Back to Assigned Requests</Link></Button></div>
    </div>
  );
}
