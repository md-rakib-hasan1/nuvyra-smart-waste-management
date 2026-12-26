"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import { formatCurrency } from "@/lib/format-currency";

type RequestStatus = "REQUESTED" | "APPROVED" | "SCHEDULED" | "COLLECTED" | "REJECTED" | "AWAITING_PAYMENT" | "PAID" | "COMPLETED" | "CANCELLED";
type OperatorAction = "approve" | "reassign" | null;
type MutationKind = "approve" | "reject" | "reassign" | null;
interface RecyclingData { recyclableWeightKg: number; nonRecyclableWeightKg: number; processingNotes?: string; processingStatus: "PENDING" | "PROCESSED" }
interface RequestCategory { categoryId: string; estimatedWeightKg: number; actualCollectedWeightKg?: number; description?: string; imageReference?: string; pricePerKgSnapshot: number; recycling?: RecyclingData }
interface AdminRequest {
  id: string; requestNumber: string; customerName: string; customerEmail: string;
  customerId?: string; operatorId?: string; collectionAreaId: string; collectionAreaCity: string;
  pickupAddress: string; preferredPickupDate: string; preferredTimeSlot: string; additionalInstructions?: string;
  categories: RequestCategory[]; estimatedCollectionFee: number; finalCollectionFee?: number;
  status: RequestStatus; paymentStatus: "UNPAID" | "PAID"; rejectionReason?: string;
  confirmedPickupDate?: string; confirmedPickupTimeSlot?: string; collectionDate?: string;
  collectionNotes?: string; collectionProofImageReference?: string; createdAt: string; updatedAt?: string;
}
interface OperatorProfile { id: string; name: string; email: string; phoneNumber?: string | null; isActive: boolean }
interface OperatorSummary extends OperatorProfile { role: "operator" }
interface Pagination { page: number; limit: number; total: number; totalPages: number }

const REQUEST_STATUSES = ["REQUESTED", "APPROVED", "SCHEDULED", "COLLECTED", "REJECTED", "AWAITING_PAYMENT", "PAID", "COMPLETED", "CANCELLED"] as const;
const selectClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const numberFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

const dateOnlyFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const timestampFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(Date.parse(value)); }
function formatStatus(value: string) { return value.split("_").map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(" "); }
function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "COMPLETED" || status === "PAID") return "default";
  if (status === "REJECTED" || status === "CANCELLED") return "destructive";
  if (status === "REQUESTED" || status === "AWAITING_PAYMENT") return "secondary";
  return "outline";
}
function optionalString(value: unknown): string | undefined { return typeof value === "string" && value.length > 0 ? value : undefined; }
function optionalDate(value: unknown): string | undefined { return value === undefined || value === null ? undefined : isDate(value) ? value : undefined; }
function objectId(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value;
  if (isRecord(value) && typeof value._id === "string" && value._id.trim()) return value._id;
  return null;
}
function nonnegative(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value) && value >= 0; }

function parseRequest(value: unknown): AdminRequest | null {
  if (!isRecord(value)) return null;
  const id = objectId(value._id);
  if (!id || typeof value.requestNumber !== "string" || !value.requestNumber.trim() || typeof value.customerName !== "string" || typeof value.customerEmail !== "string" || !isDate(value.createdAt) || !isDate(value.preferredPickupDate) || typeof value.preferredTimeSlot !== "string" || typeof value.pickupAddress !== "string" || typeof value.collectionAreaCity !== "string" || !objectId(value.collectionAreaId) || !Array.isArray(value.wasteCategories) || !nonnegative(value.estimatedCollectionFee) || typeof value.status !== "string" || !REQUEST_STATUSES.includes(value.status as RequestStatus) || (value.paymentStatus !== "PAID" && value.paymentStatus !== "UNPAID")) return null;
  const operatorId = value.operatorId === undefined || value.operatorId === null ? undefined : objectId(value.operatorId);
  if (value.operatorId !== undefined && value.operatorId !== null && !operatorId) return null;
  const finalCollectionFee = value.finalCollectionFee === undefined || value.finalCollectionFee === null ? undefined : value.finalCollectionFee;
  if (finalCollectionFee !== undefined && !nonnegative(finalCollectionFee)) return null;
  const confirmedPickupDate = optionalDate(value.confirmedPickupDate);
  const collectionDate = optionalDate(value.collectionDate);
  const updatedAt = optionalDate(value.updatedAt);
  if ((value.confirmedPickupDate != null && !confirmedPickupDate) || (value.collectionDate != null && !collectionDate) || (value.updatedAt != null && !updatedAt)) return null;
  const categories: RequestCategory[] = [];
  for (const entry of value.wasteCategories) {
    if (!isRecord(entry) || !objectId(entry.categoryId) || !nonnegative(entry.estimatedWeightKg) || !nonnegative(entry.pricePerKgSnapshot)) return null;
    const actualCollectedWeightKg = entry.actualCollectedWeightKg === undefined || entry.actualCollectedWeightKg === null ? undefined : entry.actualCollectedWeightKg;
    if (actualCollectedWeightKg !== undefined && !nonnegative(actualCollectedWeightKg)) return null;
    let recycling: RecyclingData | undefined;
    if (entry.recycling !== undefined && entry.recycling !== null) {
      if (!isRecord(entry.recycling) || !nonnegative(entry.recycling.recyclableWeightKg) || !nonnegative(entry.recycling.nonRecyclableWeightKg) || (entry.recycling.processingStatus !== "PENDING" && entry.recycling.processingStatus !== "PROCESSED") || (entry.recycling.processingNotes !== undefined && typeof entry.recycling.processingNotes !== "string")) return null;
      recycling = { recyclableWeightKg: entry.recycling.recyclableWeightKg, nonRecyclableWeightKg: entry.recycling.nonRecyclableWeightKg, processingStatus: entry.recycling.processingStatus, ...(typeof entry.recycling.processingNotes === "string" ? { processingNotes: entry.recycling.processingNotes } : {}) };
    }
    if ((entry.description !== undefined && typeof entry.description !== "string") || (entry.imageReference !== undefined && typeof entry.imageReference !== "string")) return null;
    categories.push({ categoryId: objectId(entry.categoryId)!, estimatedWeightKg: entry.estimatedWeightKg, pricePerKgSnapshot: entry.pricePerKgSnapshot, ...(actualCollectedWeightKg !== undefined ? { actualCollectedWeightKg } : {}), ...(typeof entry.description === "string" ? { description: entry.description } : {}), ...(typeof entry.imageReference === "string" ? { imageReference: entry.imageReference } : {}), ...(recycling ? { recycling } : {}) });
  }
  for (const key of ["additionalInstructions", "confirmedPickupTimeSlot", "collectionNotes", "collectionProofImageReference", "rejectionReason"] as const) if (value[key] !== undefined && typeof value[key] !== "string") return null;
  return {
    id, requestNumber: value.requestNumber, customerName: value.customerName, customerEmail: value.customerEmail,
    ...(typeof value.customerId === "string" ? { customerId: value.customerId } : {}), ...(operatorId ? { operatorId } : {}),
    collectionAreaId: objectId(value.collectionAreaId)!, collectionAreaCity: value.collectionAreaCity, pickupAddress: value.pickupAddress,
    preferredPickupDate: value.preferredPickupDate, preferredTimeSlot: value.preferredTimeSlot, categories,
    estimatedCollectionFee: value.estimatedCollectionFee, status: value.status as RequestStatus, paymentStatus: value.paymentStatus,
    createdAt: value.createdAt, ...(updatedAt ? { updatedAt } : {}), ...(finalCollectionFee !== undefined ? { finalCollectionFee } : {}),
    ...(confirmedPickupDate ? { confirmedPickupDate } : {}), ...(collectionDate ? { collectionDate } : {}),
    ...(optionalString(value.additionalInstructions) ? { additionalInstructions: optionalString(value.additionalInstructions) } : {}),
    ...(optionalString(value.confirmedPickupTimeSlot) ? { confirmedPickupTimeSlot: optionalString(value.confirmedPickupTimeSlot) } : {}),
    ...(optionalString(value.collectionNotes) ? { collectionNotes: optionalString(value.collectionNotes) } : {}),
    ...(optionalString(value.collectionProofImageReference) ? { collectionProofImageReference: optionalString(value.collectionProofImageReference) } : {}),
    ...(optionalString(value.rejectionReason) ? { rejectionReason: optionalString(value.rejectionReason) } : {}),
  };
}
function parseRequestEnvelope(value: unknown): AdminRequest | null {
  return isRecord(value) && value.success === true ? parseRequest(value.data) : null;
}
function parsePagination(value: unknown): Pagination | null {
  if (!isRecord(value)) return null;
  const { page, limit, total, totalPages } = value;
  if (typeof page !== "number" || !Number.isInteger(page) || page < 1 || typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || typeof total !== "number" || !Number.isInteger(total) || total < 0 || typeof totalPages !== "number" || !Number.isInteger(totalPages) || totalPages < 0) return null;
  return { page, limit, total, totalPages };
}
function parseOperators(value: unknown): { operators: OperatorSummary[]; pagination: Pagination } | null {
  if (!isRecord(value) || value.success !== true || !Array.isArray(value.data)) return null;
  const pagination = parsePagination(value.pagination);
  if (!pagination) return null;
  const operators: OperatorSummary[] = [];
  for (const row of value.data) {
    if (!isRecord(row) || typeof row.id !== "string" || !row.id || typeof row.name !== "string" || typeof row.email !== "string" || row.role !== "operator" || typeof row.isActive !== "boolean" || (row.phoneNumber !== null && row.phoneNumber !== undefined && typeof row.phoneNumber !== "string")) return null;
    operators.push({ id: row.id, name: row.name, email: row.email, role: "operator", isActive: row.isActive, ...(typeof row.phoneNumber === "string" || row.phoneNumber === null ? { phoneNumber: row.phoneNumber } : {}) });
  }
  return { operators, pagination };
}
function parseOperatorProfile(value: unknown): OperatorProfile | null {
  if (!isRecord(value) || value.success !== true || !isRecord(value.data)) return null;
  const row = value.data;
  if (typeof row.id !== "string" || !row.id || typeof row.name !== "string" || typeof row.email !== "string" || typeof row.isActive !== "boolean" || (row.phoneNumber !== null && row.phoneNumber !== undefined && typeof row.phoneNumber !== "string")) return null;
  return { id: row.id, name: row.name, email: row.email, isActive: row.isActive, ...(typeof row.phoneNumber === "string" || row.phoneNumber === null ? { phoneNumber: row.phoneNumber } : {}) };
}

async function fetchRequest(requestId: string, token: string): Promise<AdminRequest> {
  const result = parseRequestEnvelope(await apiFetch<unknown>(`/api/collection-requests/${encodeURIComponent(requestId)}`, { token }));
  if (!result) throw new Error("The request response was not in the expected format.");
  return result;
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-1"><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="break-words text-sm">{children}</dd></div>;
}
function dateOnly(value?: string) { return value ? dateOnlyFormat.format(new Date(value)) : "Not available"; }
function timestamp(value?: string) { return value ? timestampFormat.format(new Date(value)) : "Not available"; }
function messageFor(error: unknown, fallback: string) { return error instanceof Error && error.message ? error.message : fallback; }

export function AdminRequestDetails({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [request, setRequest] = useState<AdminRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [categoryNames, setCategoryNames] = useState<Record<string, string>>({});
  const [operatorProfile, setOperatorProfile] = useState<OperatorProfile | null>(null);
  const [operatorState, setOperatorState] = useState<"none" | "loading" | "ready" | "unavailable">("none");
  const [operatorAction, setOperatorAction] = useState<OperatorAction>(null);
  const [operatorPage, setOperatorPage] = useState(1);
  const [operators, setOperators] = useState<OperatorSummary[]>([]);
  const [operatorPagination, setOperatorPagination] = useState<Pagination | null>(null);
  const [operatorLoading, setOperatorLoading] = useState(false);
  const [operatorError, setOperatorError] = useState<string | null>(null);
  const [operatorLoadAttempt, setOperatorLoadAttempt] = useState(0);
  const [selectedOperatorId, setSelectedOperatorId] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [mutation, setMutation] = useState<MutationKind>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const mutationRef = useRef(false);
  const requestSequenceRef = useRef(0);
  const expiredRef = useRef(false);

  const expireSession = useCallback(() => {
    if (expiredRef.current) return;
    expiredRef.current = true; clearAuthToken(); router.replace("/login");
  }, [router]);

  const loadRequest = useCallback(async (showLoading = true): Promise<AdminRequest | null> => {
    const sequence = ++requestSequenceRef.current;
    if (showLoading) { setLoading(true); setLoadError(null); setNotFound(false); }
    const token = getAuthToken();
    if (!token) { expireSession(); return null; }
    try {
      const result = await fetchRequest(requestId, token);
      if (sequence !== requestSequenceRef.current) return null;
      setRequest(result); setLoadError(null); setNotFound(false);
      return result;
    } catch (cause) {
      if (sequence !== requestSequenceRef.current) return null;
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return null; }
      if (cause instanceof ApiError && cause.status === 404) { setNotFound(true); setLoadError(null); }
      else setLoadError(cause instanceof ApiError && cause.status === 400 ? "This request link is invalid." : messageFor(cause, "The request could not be loaded."));
      return null;
    } finally { if (sequence === requestSequenceRef.current && showLoading) setLoading(false); }
  }, [expireSession, requestId]);

  useEffect(() => { let active = true; void Promise.resolve().then(() => active ? loadRequest() : null); return () => { active = false; requestSequenceRef.current += 1; }; }, [loadRequest]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      try {
        const result = await apiFetch<unknown>("/api/categories/active");
        if (!active || !isRecord(result) || result.success !== true || !Array.isArray(result.data)) return;
        const names: Record<string, string> = {};
        for (const category of result.data) if (isRecord(category) && typeof category._id === "string" && typeof category.name === "string" && category.name.trim()) names[category._id] = category.name;
        setCategoryNames(names);
      } catch { /* Stored IDs remain visible when active-category lookup is unavailable. */ }
    });
    return () => { active = false; };
  }, []);

  const assignedOperatorId = request?.operatorId;
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      if (!assignedOperatorId) { setOperatorProfile(null); setOperatorState("none"); return; }
      setOperatorState("loading");
      const token = getAuthToken();
      if (!token) { expireSession(); return; }
      try {
        const profile = parseOperatorProfile(await apiFetch<unknown>(`/api/operators/${encodeURIComponent(assignedOperatorId)}`, { token }));
        if (!active) return;
        if (profile) { setOperatorProfile(profile); setOperatorState("ready"); }
        else { setOperatorProfile(null); setOperatorState("unavailable"); }
      } catch (cause) {
        if (!active) return;
        if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; }
        setOperatorProfile(null); setOperatorState("unavailable");
      }
    });
    return () => { active = false; };
  }, [assignedOperatorId, expireSession]);

  useEffect(() => {
    if (!operatorAction) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setOperatorLoading(true); setOperatorError(null); setOperators([]); setOperatorPagination(null);
      const token = getAuthToken();
      if (!token) { expireSession(); return; }
      try {
        const parsed = parseOperators(await apiFetch<unknown>(`/api/operators?isActive=true&page=${operatorPage}&limit=100`, { token }));
        if (!active) return;
        if (!parsed) { setOperatorError("The active Operator response was not in the expected format."); return; }
        setOperators(parsed.operators.filter((operator) => operator.isActive)); setOperatorPagination(parsed.pagination);
      } catch (cause) {
        if (!active) return;
        if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; }
        setOperatorError(messageFor(cause, "Active Operators could not be loaded."));
      } finally { if (active) setOperatorLoading(false); }
    });
    return () => { active = false; };
  }, [expireSession, operatorAction, operatorLoadAttempt, operatorPage]);

  async function refreshAfterConflict() {
    const refreshed = await loadRequest(false);
    if (!refreshed) {
      setRequest(null);
      setLoadError("The request changed, but its latest details could not be refreshed. Try loading it again.");
      toast.error("Request state changed", { description: "The latest details could not be loaded. Retry before taking another action." });
      return;
    }
    toast.error("Request state changed", { description: "The request was refreshed. Review its current status before trying again." });
  }

  async function performMutation(kind: Exclude<MutationKind, null>, body: { operatorId: string } | { reason: string }) {
    if (mutationRef.current) return;
    mutationRef.current = true; setMutation(kind); setActionError(null);
    const token = getAuthToken();
    if (!token) { mutationRef.current = false; setMutation(null); expireSession(); return; }
    const path = kind === "approve" ? "approve" : kind === "reject" ? "reject" : "assign";
    let mutationSucceeded = false;
    try {
      await apiFetch<unknown>(`/api/collection-requests/${encodeURIComponent(requestId)}/${path}`, { method: "PATCH", token, body });
      mutationSucceeded = true;
      const refreshed = await fetchRequest(requestId, token);
      const persisted = kind === "approve"
        ? refreshed.status === "APPROVED" && refreshed.operatorId === (body as { operatorId: string }).operatorId
        : kind === "reassign"
          ? (refreshed.status === "APPROVED" || refreshed.status === "SCHEDULED") && refreshed.operatorId === (body as { operatorId: string }).operatorId
          : refreshed.status === "REJECTED" && refreshed.rejectionReason === (body as { reason: string }).reason;
      setRequest(refreshed); setLoadError(null); setNotFound(false);
      if (!persisted) {
        setActionError("The refreshed request does not show the expected persisted change. Review its current details.");
        toast.error("Change not confirmed", { description: "The server response did not confirm the expected request state." });
        return;
      }
      setOperatorAction(null); setRejectOpen(false); setReason(""); setSelectedOperatorId("");
      toast.success(kind === "approve" ? "Request approved" : kind === "reject" ? "Request rejected" : "Operator reassigned", { description: "The updated request was reloaded from the server." });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { expireSession(); return; }
      if (cause instanceof ApiError && cause.status === 409) {
        setOperatorAction(null); setRejectOpen(false);
        await refreshAfterConflict();
        return;
      }
      if (cause instanceof ApiError && cause.status === 404) {
        setNotFound(true); setLoadError(null); setOperatorAction(null); setRejectOpen(false);
        toast.error("Request unavailable", { description: "This request no longer exists." });
        return;
      }
      if (mutationSucceeded) {
        setRequest(null); setLoadError("The change was submitted, but the updated request could not be verified. Reload the request before taking another action.");
        setOperatorAction(null); setRejectOpen(false);
      }
      const description = cause instanceof ApiError && cause.status === 403
        ? "Your account is not allowed to make this change."
        : cause instanceof ApiError && cause.status === 400
          ? cause.message
          : cause instanceof ApiError && cause.status >= 500
            ? "The server could not complete the change. Try again."
            : messageFor(cause, "The change could not be completed. Check your connection and try again.");
      setActionError(description);
      toast.error("Request update failed", { description });
    } finally { mutationRef.current = false; setMutation(null); }
  }

  function openOperatorDialog(action: Exclude<OperatorAction, null>) {
    setSelectedOperatorId(""); setOperatorPage(1); setOperatorLoading(true); setOperators([]); setOperatorPagination(null); setOperatorError(null); setOperatorAction(action); setActionError(null);
  }

  if (loading) return <section aria-label="Loading request details" className="grid gap-4"><Skeleton className="h-8 w-52" /><Skeleton className="h-40 w-full" /><div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-64 w-full" /><Skeleton className="h-64 w-full" /></div></section>;
  if (notFound) return <section role="status" className="grid gap-3 rounded-xl border border-border bg-card p-6"><h2 className="font-semibold">Request not found</h2><p className="text-sm text-muted-foreground">This request may have been removed or the link may no longer be available.</p><Button asChild variant="outline" className="justify-self-start"><Link href="/admin/requests">Back to Manage Requests</Link></Button></section>;
  if (loadError || !request) return <section className="grid gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-6" role="alert"><h2 className="font-semibold">Request details unavailable</h2><p className="text-sm text-muted-foreground">{loadError ?? "The request could not be loaded."}</p><div className="flex flex-wrap gap-2"><Button type="button" onClick={() => void loadRequest()}>Try again</Button><Button asChild variant="outline"><Link href="/admin/requests">Back to Manage Requests</Link></Button></div></section>;

  const canReject = request.status === "REQUESTED" || request.status === "APPROVED" || request.status === "SCHEDULED";
  const canReassign = request.status === "APPROVED" || request.status === "SCHEDULED";
  const canApprove = request.status === "REQUESTED";
  const reasonLength = reason.trim().length;
  const controlsDisabled = mutation !== null;

  return <section className="grid gap-5" aria-busy={mutation !== null}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><Link href="/admin/requests" className="text-sm text-muted-foreground underline underline-offset-4">Back to Manage Requests</Link><h2 className="mt-2 font-mono text-xl font-semibold">{request.requestNumber}</h2><p className="mt-1 text-sm text-muted-foreground">Created {timestamp(request.createdAt)}</p><div className="mt-3 flex flex-wrap gap-2"><Badge variant={statusVariant(request.status)}>{formatStatus(request.status)}</Badge><Badge variant={request.paymentStatus === "PAID" ? "default" : "outline"}>{request.paymentStatus}</Badge></div></div><div className="flex flex-wrap gap-2">{canApprove && <Button type="button" disabled={controlsDisabled} onClick={() => openOperatorDialog("approve")}>Approve and assign</Button>}{canReassign && <Button type="button" variant="outline" disabled={controlsDisabled} onClick={() => openOperatorDialog("reassign")}>Reassign Operator</Button>}{canReject && <Button type="button" variant="destructive" disabled={controlsDisabled} onClick={() => { setReason(""); setActionError(null); setRejectOpen(true); }}>Reject request</Button>}</div></div>
    {actionError && !operatorAction && !rejectOpen ? <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">{actionError}</p> : null}

    <div className="grid gap-4 xl:grid-cols-2">
      <Card><CardHeader><CardTitle>Customer and pickup</CardTitle></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-2"><Info label="Customer">{request.customerName}</Info><Info label="Email"><a className="underline underline-offset-4" href={`mailto:${request.customerEmail}`}>{request.customerEmail}</a></Info><Info label="Pickup address">{request.pickupAddress}</Info><Info label="City / area">{request.collectionAreaCity}<span className="mt-1 block text-xs text-muted-foreground">Area reference: {request.collectionAreaId}</span></Info><Info label="Preferred pickup">{dateOnly(request.preferredPickupDate)} · {request.preferredTimeSlot}</Info><Info label="Additional instructions">{request.additionalInstructions || "None provided"}</Info></dl></CardContent></Card>
      <Card><CardHeader><CardTitle>Assigned Operator</CardTitle><CardDescription>Operator profile is loaded separately because the request response stores only the Operator ID.</CardDescription></CardHeader><CardContent>{!request.operatorId ? <p className="text-sm text-muted-foreground">No Operator is assigned.</p> : operatorState === "unavailable" ? <p className="text-sm text-muted-foreground">The assigned Operator profile is unavailable.</p> : operatorState !== "ready" || operatorProfile?.id !== request.operatorId ? <div role="status" className="grid gap-2"><Skeleton className="h-4 w-36" /><Skeleton className="h-4 w-52" /></div> : <dl className="grid gap-4 sm:grid-cols-2"><Info label="Name">{operatorProfile.name}</Info><Info label="Email">{operatorProfile.email}</Info><Info label="Phone">{operatorProfile.phoneNumber || "Not available"}</Info><Info label="Account status"><Badge variant={operatorProfile.isActive ? "default" : "secondary"}>{operatorProfile.isActive ? "Active" : "Inactive"}</Badge></Info></dl>}</CardContent></Card>
      <Card className="xl:col-span-2"><CardHeader><CardTitle>Waste categories</CardTitle><CardDescription>Estimated weights and saved price snapshots are retained alongside any recorded collection data.</CardDescription></CardHeader><CardContent>{request.categories.length === 0 ? <p className="text-sm text-muted-foreground">No categories are recorded.</p> : <div className="grid gap-3 md:grid-cols-2">{request.categories.map((category, index) => <div key={`${category.categoryId}-${index}`} className="rounded-xl border border-border p-4"><h3 className="font-medium">{categoryNames[category.categoryId] ?? `Category ${category.categoryId}`}</h3><p className="mt-1 text-xs text-muted-foreground">Stored category ID: {category.categoryId}</p>{category.description ? <p className="mt-3 text-sm">{category.description}</p> : null}<dl className="mt-3 grid grid-cols-2 gap-3"><Info label="Estimated weight">{numberFormat.format(category.estimatedWeightKg)} kg</Info><Info label="Actual collected">{category.actualCollectedWeightKg === undefined ? "Not recorded" : `${numberFormat.format(category.actualCollectedWeightKg)} kg`}</Info><Info label="Saved price / kg">{formatCurrency(category.pricePerKgSnapshot)}</Info></dl>{category.imageReference ? <p className="mt-3 break-all text-xs text-muted-foreground">Category image reference: {category.imageReference}</p> : null}{category.recycling ? <div className="mt-4 rounded-lg bg-muted/50 p-3"><h4 className="text-sm font-medium">Recycling</h4><dl className="mt-2 grid grid-cols-2 gap-3"><Info label="Recyclable">{numberFormat.format(category.recycling.recyclableWeightKg)} kg</Info><Info label="Non-recyclable">{numberFormat.format(category.recycling.nonRecyclableWeightKg)} kg</Info><Info label="Processing status">{category.recycling.processingStatus}</Info><Info label="Processing notes">{category.recycling.processingNotes || "None recorded"}</Info></dl></div> : <p className="mt-3 text-xs text-muted-foreground">No recycling record is stored for this category.</p>}</div>)}</div>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Fees and payment</CardTitle></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-2"><Info label="Estimated collection fee">{formatCurrency(request.estimatedCollectionFee)}</Info><Info label="Final collection fee">{request.finalCollectionFee === undefined ? "Not calculated" : formatCurrency(request.finalCollectionFee)}</Info><Info label="Payment status">{request.paymentStatus}</Info><Info label="Request status">{formatStatus(request.status)}</Info></dl></CardContent></Card>
      <Card><CardHeader><CardTitle>Schedule and collection</CardTitle></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-2"><Info label="Confirmed pickup date">{dateOnly(request.confirmedPickupDate)}</Info><Info label="Confirmed pickup time">{request.confirmedPickupTimeSlot || "Not available"}</Info><Info label="Collection date">{dateOnly(request.collectionDate)}</Info><Info label="Collection notes">{request.collectionNotes || "None recorded"}</Info><Info label="Collection proof reference">{request.collectionProofImageReference || "Not available"}</Info><Info label="Last updated">{timestamp(request.updatedAt)}</Info></dl></CardContent></Card>
      {request.rejectionReason ? <Card className="xl:col-span-2"><CardHeader><CardTitle>Rejection reason</CardTitle></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm">{request.rejectionReason}</p></CardContent></Card> : null}
    </div>

    <Dialog.Root open={operatorAction !== null} onOpenChange={(open) => { if (!open && !controlsDisabled) { setOperatorAction(null); setActionError(null); } }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="admin-operator-action-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">{operatorAction === "approve" ? "Approve and assign Operator" : "Reassign Operator"}</Dialog.Title><Dialog.Description id="admin-operator-action-description" className="text-sm text-muted-foreground">Choose an active Operator. The server validates the assignment when saved.</Dialog.Description>{operatorLoading ? <div role="status" className="grid gap-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-4 w-40" /></div> : operatorError ? <div role="alert" className="grid gap-2"><p className="text-sm text-destructive">{operatorError}</p><Button type="button" variant="outline" onClick={() => setOperatorLoadAttempt((value) => value + 1)}>Retry Operators</Button></div> : operators.length === 0 ? <p className="text-sm text-muted-foreground">No active Operators are available on this page.</p> : <div className="grid gap-2"><label htmlFor="admin-operator-select" className="text-sm font-medium">Active Operator</label><select id="admin-operator-select" className={selectClass} value={selectedOperatorId} onChange={(event) => setSelectedOperatorId(event.target.value)}><option value="">Select an Operator</option>{operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.name} · {operator.email}</option>)}</select></div>}{operatorPagination && operatorPagination.totalPages > 1 ? <div className="flex items-center justify-between"><Button type="button" variant="outline" size="sm" disabled={operatorPage <= 1 || operatorLoading} onClick={() => { setSelectedOperatorId(""); setOperatorPage((value) => value - 1); }}>Previous Operators</Button><span className="text-xs text-muted-foreground">Page {operatorPage} of {operatorPagination.totalPages}</span><Button type="button" variant="outline" size="sm" disabled={operatorPage >= operatorPagination.totalPages || operatorLoading} onClick={() => { setSelectedOperatorId(""); setOperatorPage((value) => value + 1); }}>Next Operators</Button></div> : null}{actionError ? <p role="alert" className="text-sm text-destructive">{actionError}</p> : null}<div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={controlsDisabled} onClick={() => setOperatorAction(null)}>Cancel</Button><Button type="button" disabled={controlsDisabled || !selectedOperatorId || operatorLoading || Boolean(operatorError)} onClick={() => operatorAction && void performMutation(operatorAction, { operatorId: selectedOperatorId })}>{mutation === "approve" ? "Approving..." : mutation === "reassign" ? "Reassigning..." : operatorAction === "approve" ? "Approve and assign" : "Save reassignment"}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>

    <Dialog.Root open={rejectOpen} onOpenChange={(open) => { if (!controlsDisabled) setRejectOpen(open); }}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby="admin-reject-description" className="fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-xl sm:p-6"><Dialog.Title className="text-lg font-semibold">Reject collection request</Dialog.Title><Dialog.Description id="admin-reject-description" className="text-sm text-muted-foreground">A rejection reason is required and will be saved with the request.</Dialog.Description><label htmlFor="admin-rejection-reason" className="text-sm font-medium">Reason</label><textarea id="admin-rejection-reason" className="min-h-32 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50" maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} aria-describedby="admin-rejection-count" aria-invalid={reasonLength === 0 || reasonLength > 1000} /><p id="admin-rejection-count" className="text-xs text-muted-foreground">{reasonLength} / 1000 characters</p>{actionError ? <p role="alert" className="text-sm text-destructive">{actionError}</p> : null}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={controlsDisabled} onClick={() => setRejectOpen(false)}>Cancel</Button><Button type="button" variant="destructive" disabled={controlsDisabled || reasonLength < 1 || reasonLength > 1000} onClick={() => void performMutation("reject", { reason: reason.trim() })}>{mutation === "reject" ? "Rejecting..." : "Confirm rejection"}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
  </section>;
}
