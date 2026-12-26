
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import { formatCurrency } from "@/lib/format-currency";

type DetailCategory = {
  name: string;
  estimatedWeightKg: number;
  imageReference?: string;
  actualCollectedWeightKg?: number;
  recycling?: {
    recyclableWeightKg: number;
    nonRecyclableWeightKg: number;
    processingNotes?: string;
    processingStatus: string;
  };
};

type RequestDetail = {
  requestNumber: string;
  createdAt: string;
  updatedAt: string;
  wasteCategories: DetailCategory[];
  collectionAreaCity: string;
  areaName?: string;
  pickupAddress: string;
  preferredPickupDate: string;
  preferredTimeSlot: string;
  confirmedPickupDate?: string;
  confirmedPickupTimeSlot?: string;
  assignedOperatorName?: string | null;
  estimatedCollectionFee: number;
  finalCollectionFee?: number;
  status: string;
  paymentStatus: string;
  additionalInstructions?: string;
  collectionNotes?: string;
  rejectionReason?: string;
  collectionProofImageReference?: string;
  collectionDate?: string;
};

type CheckoutResponse = {
  success: boolean;
  data?: {
    checkoutUrl?: string;
  };
};

const cancellable = ["REQUESTED", "APPROVED", "SCHEDULED"];

const dateTime = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

const dateOnly = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function formatDate(value?: string, onlyDate = false) {
  if (!value) return "Not available";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Not available"
    : (onlyDate ? dateOnly : dateTime).format(date);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
function safeImageUrl(value?: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function parseDetail(value: unknown): RequestDetail | null {
  if (!isRecord(value) || !isRecord(value.data)) return null;

  const data = value.data;
  const area = data.collectionAreaId;

  if (
    typeof data.requestNumber !== "string" ||
    typeof data.createdAt !== "string" ||
    typeof data.updatedAt !== "string" ||
    typeof data.status !== "string" ||
    typeof data.paymentStatus !== "string" ||
    typeof data.pickupAddress !== "string" ||
    typeof data.collectionAreaCity !== "string" ||
    typeof data.preferredPickupDate !== "string" ||
    typeof data.preferredTimeSlot !== "string" ||
    typeof data.estimatedCollectionFee !== "number" ||
    !Array.isArray(data.wasteCategories)
  ) {
    return null;
  }

  const wasteCategories: DetailCategory[] = [];

  for (const entry of data.wasteCategories) {
    if (
      !isRecord(entry) ||
      !isRecord(entry.categoryId) ||
      typeof entry.categoryId.name !== "string" ||
      typeof entry.estimatedWeightKg !== "number"
    ) {
      return null;
    }

    const recycling = isRecord(entry.recycling)
      ? entry.recycling
      : undefined;

    wasteCategories.push({
      name: entry.categoryId.name,
      estimatedWeightKg: entry.estimatedWeightKg,
      ...(typeof entry.imageReference === "string"
        ? { imageReference: entry.imageReference }
        : {}),
      ...(typeof entry.actualCollectedWeightKg === "number"
        ? { actualCollectedWeightKg: entry.actualCollectedWeightKg }
        : {}),
      ...(recycling &&
      typeof recycling.recyclableWeightKg === "number" &&
      typeof recycling.nonRecyclableWeightKg === "number"
        ? {
            recycling: {
              recyclableWeightKg: recycling.recyclableWeightKg,
              nonRecyclableWeightKg: recycling.nonRecyclableWeightKg,
              processingStatus:
                typeof recycling.processingStatus === "string"
                  ? recycling.processingStatus
                  : "PENDING",
              ...(typeof recycling.processingNotes === "string"
                ? { processingNotes: recycling.processingNotes }
                : {}),
            },
          }
        : {}),
    });
  }

  return {
    requestNumber: data.requestNumber,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    wasteCategories,
    collectionAreaCity: data.collectionAreaCity,
    ...(isRecord(area) && typeof area.name === "string"
      ? { areaName: area.name }
      : {}),
    pickupAddress: data.pickupAddress,
    preferredPickupDate: data.preferredPickupDate,
    preferredTimeSlot: data.preferredTimeSlot,
    ...(typeof data.confirmedPickupDate === "string"
      ? { confirmedPickupDate: data.confirmedPickupDate }
      : {}),
    ...(typeof data.confirmedPickupTimeSlot === "string"
      ? { confirmedPickupTimeSlot: data.confirmedPickupTimeSlot }
      : {}),
    assignedOperatorName:
      typeof data.assignedOperatorName === "string"
        ? data.assignedOperatorName
        : null,
    estimatedCollectionFee: data.estimatedCollectionFee,
    ...(typeof data.finalCollectionFee === "number"
      ? { finalCollectionFee: data.finalCollectionFee }
      : {}),
    status: data.status,
    paymentStatus: data.paymentStatus,
    ...(typeof data.additionalInstructions === "string"
      ? { additionalInstructions: data.additionalInstructions }
      : {}),
    ...(typeof data.collectionNotes === "string"
      ? { collectionNotes: data.collectionNotes }
      : {}),
    ...(typeof data.rejectionReason === "string"
      ? { rejectionReason: data.rejectionReason }
      : {}),
    ...(typeof data.collectionProofImageReference === "string"
      ? {
          collectionProofImageReference:
            data.collectionProofImageReference,
        }
      : {}),
    ...(typeof data.collectionDate === "string"
      ? { collectionDate: data.collectionDate }
      : {}),
  };
}

export function CustomerRequestDetails({
  requestId,
}: {
  requestId: string;
}) {
  const router = useRouter();

  const [request, setRequest] = useState<RequestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [startingCheckout, setStartingCheckout] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);

    const token = getAuthToken();

    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }

    try {
      const result = await apiFetch<unknown>(
        `/api/collection-requests/mine/${encodeURIComponent(requestId)}`,
        { token },
      );

      const parsed = parseDetail(result);

      if (!parsed) {
        throw new Error("We received an unexpected request response.");
      }

      setRequest(parsed);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthToken();
        router.replace("/login");
      } else if (cause instanceof ApiError && cause.status === 404) {
        setNotFound(true);
      } else {
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not load this request.",
        );
      }
    } finally {
      setLoading(false);
    }
  }, [requestId, router]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void load();
    });

    return () => cancelAnimationFrame(frame);
  }, [load]);

  async function startCheckout() {
    if (startingCheckout) return;

    const token = getAuthToken();

    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }

    setStartingCheckout(true);

    try {
      const result = await apiFetch<CheckoutResponse>(
        `/api/payments/requests/${encodeURIComponent(requestId)}/checkout`,
        {
          method: "POST",
          token,
          body: {},
        },
      );

      const checkoutUrl = result?.data?.checkoutUrl;

      if (
        !result?.success ||
        typeof checkoutUrl !== "string" ||
        !checkoutUrl.startsWith("https://")
      ) {
        throw new Error("Stripe Checkout URL was not returned.");
      }

      window.location.assign(checkoutUrl);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }

      if (cause instanceof ApiError && cause.status === 409) {
        toast.error(
          "This request is not eligible for payment or a payment attempt is already active.",
        );
        await load();
        return;
      }

      toast.error(
        cause instanceof Error
          ? cause.message
          : "Could not start Stripe Checkout.",
      );
    } finally {
      setStartingCheckout(false);
    }
  }

  async function cancelRequest() {
    const token = getAuthToken();

    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }

    setCancelling(true);

    try {
      await apiFetch(
        `/api/collection-requests/mine/${encodeURIComponent(requestId)}/cancel`,
        {
          method: "PATCH",
          token,
        },
      );

      setCancelOpen(false);
      toast.success("Request cancelled");
      await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthToken();
        router.replace("/login");
      } else if (cause instanceof ApiError && cause.status === 409) {
        setCancelOpen(false);
        toast.error(
          "This request can no longer be cancelled. Its latest status has been loaded.",
        );
        await load();
      } else {
        toast.error(
          cause instanceof Error
            ? cause.message
            : "Could not cancel this request.",
        );
      }
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="grid gap-4"
      >
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (notFound) {
    return (
      <section role="status" className="rounded-xl border p-6">
        <h2 className="font-semibold">Request not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This request may not exist or may not belong to your account.
        </p>
        <Button asChild className="mt-4" variant="outline">
          <Link href="/dashboard/requests">Back to My Requests</Link>
        </Button>
      </section>
    );
  }

  if (error || !request) {
    return (
      <section role="alert" className="rounded-xl border p-6">
        <h2 className="font-semibold">
          We could not load this request
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {error ?? "Please try again."}
        </p>
        <Button
          className="mt-4"
          variant="outline"
          onClick={() => void load()}
        >
          Try again
        </Button>
      </section>
    );
  }

  const canPay =
    request.status === "AWAITING_PAYMENT" &&
    request.paymentStatus === "UNPAID";

  const timeline = [
    {
      label: "Request submitted",
      date: request.createdAt,
      actual: true,
      dateOnly: false,
    },
    ...(request.confirmedPickupDate
      ? [
          {
            label: "Pickup confirmed",
            date: request.confirmedPickupDate,
            actual: true,
            dateOnly: true,
          },
        ]
      : []),
    ...(request.collectionDate
      ? [
          {
            label: "Waste collected",
            date: request.collectionDate,
            actual: true,
            dateOnly: true,
          },
        ]
      : []),
    {
      label: "Last updated",
      date: request.updatedAt,
      actual: false,
      dateOnly: false,
    },
  ];

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-muted-foreground">
            {request.requestNumber}
          </p>
          <h2 className="mt-1 text-2xl font-semibold">
            Collection request
          </h2>
        </div>

        <Badge
          variant={
            request.status === "REJECTED" ? "destructive" : "outline"
          }
        >
          {request.status.replaceAll("_", " ")}
        </Badge>
      </div>

      {canPay && (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle>Payment required</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                Your waste collection is complete. Pay the final
                collection fee securely through Stripe.
              </p>
              <p className="mt-2 text-2xl font-semibold">
                {request.finalCollectionFee !== undefined ? formatCurrency(request.finalCollectionFee) : "Not available"}
              </p>
            </div>

            <Button
              onClick={() => void startCheckout()}
              disabled={startingCheckout}
              className="w-full sm:w-auto"
            >
              {startingCheckout
                ? "Redirecting to Stripe..."
                : "Pay Now"}
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Pickup details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Info label="Created" value={formatDate(request.createdAt)} />
          <Info label="Pickup address" value={request.pickupAddress} />
          <Info
            label="Collection area"
            value={[request.areaName, request.collectionAreaCity]
              .filter(Boolean)
              .join(", ")}
          />
          <Info
            label="Preferred pickup"
            value={`${formatDate(request.preferredPickupDate, true)} · ${request.preferredTimeSlot}`}
          />
          <Info
            label="Confirmed pickup"
            value={
              request.confirmedPickupDate
                ? `${formatDate(request.confirmedPickupDate, true)}${request.confirmedPickupTimeSlot ? ` · ${request.confirmedPickupTimeSlot}` : ""}`
                : "Not confirmed"
            }
          />
          <Info
            label="Assigned operator"
            value={request.assignedOperatorName ?? "Not assigned"}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Categories and weights</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {request.wasteCategories.map((category, index) => (
            <div
              key={`${category.name}-${index}`}
              className="rounded-lg border p-3"
            >
              <h3 className="font-medium">{category.name}</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Estimated: {category.estimatedWeightKg} kg · Actual
                collected: {category.actualCollectedWeightKg ?? "Not recorded"} kg
              </p>

              {safeImageUrl(category.imageReference) ? (
                <div className="mt-3 grid gap-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Uploaded waste image
                  </p>
                  <Image
                    src={safeImageUrl(category.imageReference)!}
                    alt={`Uploaded waste image for ${category.name}`}
                    width={960}
                    height={640}
                    unoptimized
                    className="max-h-64 w-auto max-w-full rounded-lg border object-contain"
                  />
                </div>
              ) : null}
              {category.recycling && (
                <p className="mt-1 text-sm">
                  Recycling: {category.recycling.recyclableWeightKg} kg
                  recyclable, {category.recycling.nonRecyclableWeightKg} kg
                  non-recyclable (
                  {category.recycling.processingStatus.toLowerCase()})
                </p>
              )}

              {category.recycling?.processingNotes && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {category.recycling.processingNotes}
                </p>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Fees and statuses</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Info
            label="Estimated fee"
            value={request.estimatedCollectionFee.toFixed(2)}
          />
          <Info
            label="Final fee"
            value={request.finalCollectionFee !== undefined ? formatCurrency(request.finalCollectionFee) : "Not available"}
          />
          <Info
            label="Request status"
            value={request.status.replaceAll("_", " ")}
          />
          <Info
            label="Payment status"
            value={request.paymentStatus.replaceAll("_", " ")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notes</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {request.additionalInstructions && (
            <Info
              label="Pickup instructions"
              value={request.additionalInstructions}
            />
          )}
          {request.collectionNotes && (
            <Info
              label="Collection notes"
              value={request.collectionNotes}
            />
          )}
          {request.rejectionReason && (
            <Info
              label="Rejection reason"
              value={request.rejectionReason}
            />
          )}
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
          {!request.additionalInstructions &&
            !request.collectionNotes &&
            !request.rejectionReason &&
            !request.collectionProofImageReference && (
              <p className="text-sm text-muted-foreground">
                No notes available.
              </p>
            )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Request timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-4">
            {timeline.map((event, index) => (
              <li
                key={`${event.label}-${index}`}
                className="flex gap-3"
              >
                <span
                  aria-hidden="true"
                  className="mt-1 size-2 rounded-full bg-primary"
                />
                <div>
                  <p className="text-sm font-medium">
                    {event.label}
                    {!event.actual && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        (record update)
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(event.date, event.dateOnly)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-between gap-3">
        <Button asChild variant="outline">
          <Link href="/dashboard/requests">
            Back to My Requests
          </Link>
        </Button>

        {cancellable.includes(request.status) && (
          <Dialog.Root
            open={cancelOpen}
            onOpenChange={(open) =>
              !cancelling && setCancelOpen(open)
            }
          >
            <Dialog.Trigger asChild>
              <Button variant="destructive">
                Cancel request
              </Button>
            </Dialog.Trigger>

            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />

              <Dialog.Content
                aria-describedby="cancel-request-description"
                className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-background p-6 shadow-xl"
              >
                <Dialog.Title className="text-lg font-semibold">
                  Cancel this request?
                </Dialog.Title>

                <Dialog.Description
                  id="cancel-request-description"
                  className="mt-2 text-sm text-muted-foreground"
                >
                  This will cancel {request.requestNumber}. You
                  cannot cancel after collection starts.
                </Dialog.Description>

                <div className="mt-6 flex justify-end gap-2">
                  <Button
                    variant="outline"
                    disabled={cancelling}
                    onClick={() => setCancelOpen(false)}
                  >
                    Keep request
                  </Button>

                  <Button
                    variant="destructive"
                    disabled={cancelling}
                    onClick={() => void cancelRequest()}
                  >
                    {cancelling
                      ? "Cancelling..."
                      : "Confirm cancellation"}
                  </Button>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </div>
    </div>
  );
}

function Info({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm">
        {value}
      </p>
    </div>
  );
}
