"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format-currency";

// ---------------------------------------------------------------------------
// Types and constants (shapes verified against the backend source)
// ---------------------------------------------------------------------------

interface ActiveCategory {
  _id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  pricePerKg: number;
}

interface CollectionArea {
  id: string;
  name: string;
  city: string;
}

type LoadStatus = "loading" | "ready" | "error";

type ImageUploadStatus = "idle" | "uploading" | "uploaded" | "error";

interface CategoryRow {
  key: string;
  /** Bumped when the image is cleared so the file input remounts empty. */
  fileEpoch: number;
  categoryId: string;
  weight: string;
  description: string;
  file: File | null;
  imageReference: string | null;
  uploadStatus: ImageUploadStatus;
  uploadError: string | null;
}

interface CreatedPickupRequest {
  _id: string;
  requestNumber: string;
  status: string;
  paymentStatus: string;
  estimatedCollectionFee: number;
}

type FieldErrors = Record<string, string>;

const OBJECT_ID_PATTERN = /^[\da-fA-F]{24}$/;
const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];
const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024;

/** Shared shell for native select/textarea controls (mirrors ui/input). */
const controlShell =
  "w-full rounded-lg border border-input bg-background px-3 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm";

const selectClasses = cn(controlShell, "h-10 py-1");
const textareaClasses = cn(controlShell, "min-h-24 resize-y py-2");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Local calendar date as `YYYY-MM-DD` (used for the date input `min`). */
function toLocalDateIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function describeLoadError(error: unknown): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  return "We could not reach NUVYRA. Check your connection and try again.";
}

// ---------------------------------------------------------------------------
// Response parsing (strict, no invented fields)
// ---------------------------------------------------------------------------

function parseCategoriesPayload(data: unknown): ActiveCategory[] | null {
  if (!isRecord(data) || data.success !== true || !Array.isArray(data.data)) {
    return null;
  }

  const categories: ActiveCategory[] = [];
  for (const item of data.data) {
    if (!isRecord(item)) {
      return null;
    }
    const { _id, name, description, imageUrl, pricePerKg } = item;
    if (typeof _id !== "string" || _id.length === 0) {
      return null;
    }
    if (typeof name !== "string" || name.length === 0) {
      return null;
    }
    if (
      typeof pricePerKg !== "number" ||
      !Number.isFinite(pricePerKg) ||
      pricePerKg < 0
    ) {
      return null;
    }
    if (description !== undefined && typeof description !== "string") {
      return null;
    }
    if (imageUrl !== undefined && typeof imageUrl !== "string") {
      return null;
    }

    categories.push({
      _id,
      name,
      pricePerKg,
      ...(typeof description === "string" ? { description } : {}),
      ...(typeof imageUrl === "string" ? { imageUrl } : {}),
    });
  }
  return categories;
}

function parseCollectionAreasPayload(data: unknown): CollectionArea[] | null {
  if (!isRecord(data) || data.success !== true || !Array.isArray(data.data)) {
    return null;
  }

  const areas: CollectionArea[] = [];
  for (const item of data.data) {
    if (!isRecord(item)) {
      return null;
    }
    const { id, name, city } = item;
    if (
      typeof id !== "string" ||
      id.length === 0 ||
      typeof name !== "string" ||
      name.length === 0 ||
      typeof city !== "string" ||
      city.length === 0
    ) {
      return null;
    }
    areas.push({ id, name, city });
  }
  return areas;
}

function parseCreatedPickupRequest(
  data: unknown,
): CreatedPickupRequest | null {
  if (!isRecord(data) || data.success !== true || !isRecord(data.data)) {
    return null;
  }
  const request = data.data;
  if (
    typeof request._id !== "string" ||
    request._id.length === 0 ||
    typeof request.requestNumber !== "string" ||
    request.requestNumber.length === 0 ||
    typeof request.status !== "string" ||
    request.status.length === 0 ||
    typeof request.paymentStatus !== "string" ||
    request.paymentStatus.length === 0 ||
    typeof request.estimatedCollectionFee !== "number" ||
    !Number.isFinite(request.estimatedCollectionFee)
  ) {
    return null;
  }
  return {
    _id: request._id,
    requestNumber: request.requestNumber,
    status: request.status,
    paymentStatus: request.paymentStatus,
    estimatedCollectionFee: request.estimatedCollectionFee,
  };
}

// ---------------------------------------------------------------------------
// Zod schema — mirrors the backend createCollectionRequestSchema contract
// (server/src/modules/collection-request/collection-request.validation.ts).
// Client-side only; the server stays authoritative.
// ---------------------------------------------------------------------------

const pickupRequestSchema = z
  .object({
    wasteCategories: z
      .array(
        z
          .object({
            categoryId: z
              .string()
              .regex(OBJECT_ID_PATTERN, "Choose a waste category"),
            estimatedWeightKg: z
              .number("Estimated weight is required")
              .finite("Estimated weight must be a finite number")
              .positive("Estimated weight must be greater than 0"),
            description: z
              .string()
              .trim()
              .max(500, "Description must be 500 characters or fewer")
              .optional(),
            imageReference: z
              .string()
              .trim()
              .min(1)
              .max(2048)
              .optional(),
          })
          .strict(),
      )
      .min(1, "Select at least one waste category")
      .refine(
        (categories) =>
          new Set(
            categories.map(({ categoryId }) => categoryId.toLowerCase()),
          ).size === categories.length,
        "Each waste category can only be selected once",
      ),
    collectionAreaId: z
      .string()
      .regex(OBJECT_ID_PATTERN, "Choose a collection area"),
    pickupAddress: z
      .string()
      .trim()
      .min(1, "Pickup address is required")
      .max(500, "Pickup address must be 500 characters or fewer"),
    preferredPickupDate: z
      .iso.date("Enter a valid pickup date")
      .refine(
        (value) => value >= toLocalDateIso(new Date()),
        "Pickup date cannot be in the past",
      ),
    preferredTimeSlot: z
      .string()
      .trim()
      .min(1, "Preferred time slot is required")
      .max(100, "Time slot must be 100 characters or fewer"),
    additionalInstructions: z
      .string()
      .trim()
      .max(1000, "Additional instructions must be 1000 characters or fewer")
      .optional(),
  })
  .strict();

// ---------------------------------------------------------------------------
// Row helpers
// ---------------------------------------------------------------------------

/**
 * Only used from client event handlers; the initial row key is the literal
 * `row-1` so server and client renders always agree during hydration.
 */
let nextRowId = 2;

function createBlankRow(key: string): CategoryRow {
  return {
    key,
    fileEpoch: 0,
    categoryId: "",
    weight: "",
    description: "",
    file: null,
    imageReference: null,
    uploadStatus: "idle",
    uploadError: null,
  };
}

function createInitialRow(): CategoryRow {
  return createBlankRow("row-1");
}

function buildUploadFormData(file: File): FormData {
  // Multipart fields verified against image-upload.middleware.ts (`image`)
  // and image-upload.validation.ts (`purpose`). The browser sets the
  // multipart Content-Type boundary itself — it must not be set manually.
  const formData = new FormData();
  formData.append("purpose", "waste-image");
  formData.append("image", file);
  return formData;
}

function describeUploadError(status: number): string {
  if (status === 413) {
    return "Image must be 5 MB or smaller.";
  }
  if (status === 403) {
    return "You do not have permission to upload this image type.";
  }
  if (status === 503) {
    return "Image uploads are not configured.";
  }
  return "The image upload failed. Please try again.";
}

// ---------------------------------------------------------------------------
// Small presentational helpers
// ---------------------------------------------------------------------------

function FormError({ id, message }: { id: string; message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

function LoadPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" className="grid gap-3">
      <span className="sr-only">{`Loading ${label}…`}</span>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

function LoadFailure({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="grid gap-3 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-4"
    >
      <p className="text-sm text-destructive">{message}</p>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------

export function RequestPickupForm() {
  const router = useRouter();

  const [categories, setCategories] = useState<ActiveCategory[]>([]);
  const [categoriesStatus, setCategoriesStatus] =
    useState<LoadStatus>("loading");
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  const [areas, setAreas] = useState<CollectionArea[]>([]);
  const [areasStatus, setAreasStatus] = useState<LoadStatus>("loading");
  const [areasError, setAreasError] = useState<string | null>(null);

  const [rows, setRows] = useState<CategoryRow[]>(() => [createInitialRow()]);
  const [collectionAreaId, setCollectionAreaId] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [preferredPickupDate, setPreferredPickupDate] = useState("");
  const [preferredTimeSlot, setPreferredTimeSlot] = useState("");
  const [additionalInstructions, setAdditionalInstructions] = useState("");

  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState<CreatedPickupRequest | null>(null);

  // Today's local date, set after mount so the prerendered HTML never
  // disagrees with the browser (client-side constraint only — the backend
  // does not enforce a minimum date).
  const [todayIso, setTodayIso] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const successPanelRef = useRef<HTMLDivElement | null>(null);
  const focusFirstInvalidRef = useRef(false);
  const submitInFlightRef = useRef(false);
  const initialLoadRef = useRef(false);
  const uploadsInFlightRef = useRef<Set<string>>(new Set());

  const loadCategories = useCallback(async () => {
    setCategoriesStatus("loading");
    setCategoriesError(null);
    try {
      const data = await apiFetch<unknown>("/api/categories/active");
      const parsed = parseCategoriesPayload(data);
      if (parsed === null) {
        setCategoriesStatus("error");
        setCategoriesError(
          "Waste categories could not be loaded. Please try again.",
        );
        return;
      }
      setCategories(parsed);
      setCategoriesStatus("ready");
    } catch (error) {
      setCategoriesStatus("error");
      setCategoriesError(describeLoadError(error));
    }
  }, []);

  const loadAreas = useCallback(async () => {
    setAreasStatus("loading");
    setAreasError(null);
    try {
      const data = await apiFetch<unknown>("/api/collection-areas/active");
      const parsed = parseCollectionAreasPayload(data);
      if (parsed === null) {
        setAreasStatus("error");
        setAreasError(
          "Collection areas could not be loaded. Please try again.",
        );
        return;
      }
      setAreas(parsed);
      setAreasStatus("ready");
    } catch (error) {
      setAreasStatus("error");
      setAreasError(describeLoadError(error));
    }
  }, []);

  // The date must come from the browser's local calendar (not the
  // build-time render), so it is applied right after hydration. This is a
  // client-side constraint only — the backend does not enforce a minimum
  // date.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTodayIso(toLocalDateIso(new Date()));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (initialLoadRef.current) {
      return;
    }
    initialLoadRef.current = true;
    void loadCategories();
    void loadAreas();
  }, [loadCategories, loadAreas]);

  // Move focus to the first invalid control after a failed submission.
  useEffect(() => {
    if (!focusFirstInvalidRef.current) {
      return;
    }
    focusFirstInvalidRef.current = false;
    const target = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]',
    );
    target?.focus();
  }, [errors]);

  // Move focus to the success panel after creation.
  useEffect(() => {
    if (success !== null) {
      successPanelRef.current?.focus();
    }
  }, [success]);

  const priceByCategoryId = new Map(
    categories.map(
      (category): [string, number] => [category._id, category.pricePerKg],
    ),
  );

  // Fee preview: round2(sum(estimatedWeightKg × pricePerKg)) over rows with
  // a selected category and a valid positive weight. Estimate only — the
  // backend calculates the authoritative fee.
  const estimatedTotalFee = rows.reduce((sum, row) => {
    const price = priceByCategoryId.get(row.categoryId);
    if (price === undefined) {
      return sum;
    }
    const weight =
      row.weight.trim() === "" ? Number.NaN : Number(row.weight.trim());
    if (!Number.isFinite(weight) || weight <= 0) {
      return sum;
    }
    return sum + weight * price;
  }, 0);
  const roundedEstimate = Math.round((estimatedTotalFee + Number.EPSILON) * 100) / 100;

  const uploadsPending = rows.some((row) => row.uploadStatus === "uploading");
  const uploadsFailed = rows.some(
    (row) => row.file !== null && row.uploadStatus === "error",
  );
  const dataReady = categoriesStatus === "ready" && areasStatus === "ready";
  const submitDisabled =
    isSubmitting || uploadsPending || categoriesStatus !== "ready" || areasStatus !== "ready";

  function clearErrorKey(key: string) {
    setErrors((previous) => {
      if (previous[key] === undefined) {
        return previous;
      }
      const next: FieldErrors = {};
      for (const [entryKey, message] of Object.entries(previous)) {
        if (entryKey !== key) {
          next[entryKey] = message;
        }
      }
      return next;
    });
  }

  /** Row indices shift when a row is removed, so drop every row error. */
  function clearRowErrorKeys() {
    setErrors((previous) => {
      const next: FieldErrors = {};
      let removed = false;
      for (const [key, message] of Object.entries(previous)) {
        if (key === "wasteCategories" || key.startsWith("wasteCategories.")) {
          removed = true;
          continue;
        }
        next[key] = message;
      }
      return removed ? next : previous;
    });
  }

  function updateRow(rowKey: string, patch: Partial<CategoryRow>) {
    setRows((previous) =>
      previous.map((row) =>
        row.key === rowKey ? { ...row, ...patch } : row,
      ),
    );
  }

  function handleAddRow() {
    if (categories.length === 0 || rows.length >= categories.length) {
      return;
    }
    const key = `row-${nextRowId}`;
    nextRowId += 1;
    setRows((previous) => [...previous, createBlankRow(key)]);
  }

  function handleRemoveRow(rowKey: string) {
    if (rows.length <= 1) {
      return;
    }
    setRows((previous) => previous.filter((row) => row.key !== rowKey));
    clearRowErrorKeys();
  }

  function handleCategoryChange(rowKey: string, index: number, value: string) {
    updateRow(rowKey, { categoryId: value });
    clearErrorKey(`wasteCategories.${index}.categoryId`);
  }

  function handleWeightChange(rowKey: string, index: number, value: string) {
    updateRow(rowKey, { weight: value });
    clearErrorKey(`wasteCategories.${index}.estimatedWeightKg`);
  }

  function handleDescriptionChange(
    rowKey: string,
    index: number,
    value: string,
  ) {
    updateRow(rowKey, { description: value });
    clearErrorKey(`wasteCategories.${index}.description`);
  }

  function handleAreaChange(value: string) {
    setCollectionAreaId(value);
    clearErrorKey("collectionAreaId");
  }

  function handleAddressChange(value: string) {
    setPickupAddress(value);
    clearErrorKey("pickupAddress");
  }

  function handleDateChange(value: string) {
    setPreferredPickupDate(value);
    clearErrorKey("preferredPickupDate");
  }

  function handleSlotChange(value: string) {
    setPreferredTimeSlot(value);
    clearErrorKey("preferredTimeSlot");
  }

  function handleInstructionsChange(value: string) {
    setAdditionalInstructions(value);
    clearErrorKey("additionalInstructions");
  }

  function handleSessionExpired() {
    clearAuthToken();
    toast.error("Session expired", {
      description: "Please sign in again.",
    });
    router.replace("/login");
  }

  async function uploadImage(rowKey: string, file: File): Promise<void> {
    if (uploadsInFlightRef.current.has(rowKey)) {
      return;
    }
    uploadsInFlightRef.current.add(rowKey);
    updateRow(rowKey, {
      file,
      uploadStatus: "uploading",
      uploadError: null,
      imageReference: null,
    });

    try {
      const token = getAuthToken();
      const apiBaseUrl =
        process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000";
      // Raw fetch + FormData for multipart (apiFetch only sends JSON).
      const response = await fetch(new URL("/api/uploads/images", apiBaseUrl), {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: buildUploadFormData(file),
      });

      const rawText = await response.text();
      let body: unknown;
      try {
        body = JSON.parse(rawText);
      } catch {
        body = undefined;
      }

      if (!response.ok) {
        const message =
          isRecord(body) &&
          typeof body.message === "string" &&
          body.message.trim().length > 0
            ? body.message
            : describeUploadError(response.status);
        throw new ApiError(response.status, message);
      }

      const imageUrl =
        isRecord(body) &&
        isRecord(body.data) &&
        typeof body.data.imageUrl === "string" &&
        body.data.imageUrl.length > 0
          ? body.data.imageUrl
          : null;
      if (imageUrl === null) {
        throw new ApiError(
          response.status,
          "The server returned an unexpected response. Please try again.",
        );
      }

      updateRow(rowKey, {
        file,
        uploadStatus: "uploaded",
        uploadError: null,
        imageReference: imageUrl,
      });
    } catch (error) {
      const message =
        error instanceof ApiError && error.message.trim().length > 0
          ? error.message
          : "We could not reach NUVYRA. Check your connection and try again.";
      updateRow(rowKey, {
        file,
        uploadStatus: "error",
        uploadError: message,
        imageReference: null,
      });
      if (error instanceof ApiError && error.status === 401) {
        handleSessionExpired();
      }
    } finally {
      uploadsInFlightRef.current.delete(rowKey);
    }
  }

  function handleFileChange(rowKey: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      return;
    }
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      updateRow(rowKey, {
        file,
        uploadStatus: "error",
        uploadError: "Choose a JPEG, PNG, WebP or GIF image.",
        imageReference: null,
      });
      return;
    }
    if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
      updateRow(rowKey, {
        file,
        uploadStatus: "error",
        uploadError: "Image must be 5 MB or smaller.",
        imageReference: null,
      });
      return;
    }
    void uploadImage(rowKey, file);
  }

  function handleRetryUpload(rowKey: string) {
    const row = rows.find((candidate) => candidate.key === rowKey);
    if (!row?.file || uploadsInFlightRef.current.has(rowKey)) {
      return;
    }
    void uploadImage(rowKey, row.file);
  }

  function handleClearImage(rowKey: string) {
    setRows((previous) =>
      previous.map((row) =>
        row.key === rowKey
          ? {
              ...row,
              file: null,
              imageReference: null,
              uploadStatus: "idle" as const,
              uploadError: null,
              fileEpoch: row.fileEpoch + 1,
            }
          : row,
      ),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitInFlightRef.current) {
      return;
    }
    if (!dataReady) {
      return;
    }

    setSubmitBanner(null);

    if (uploadsPending) {
      setSubmitBanner(
        "Wait for the image uploads to finish, then submit again.",
      );
      return;
    }
    if (uploadsFailed) {
      setSubmitBanner(
        "Remove or retry the failed image upload before submitting.",
      );
      return;
    }

    const candidate = {
      wasteCategories: rows.map((row) => ({
        categoryId: row.categoryId,
        estimatedWeightKg:
          row.weight.trim() === ""
            ? Number.NaN
            : Number(row.weight.trim()),
        ...(row.description.trim() !== ""
          ? { description: row.description.trim() }
          : {}),
        ...(row.imageReference !== null
          ? { imageReference: row.imageReference }
          : {}),
      })),
      collectionAreaId,
      pickupAddress,
      preferredPickupDate,
      preferredTimeSlot,
      ...(additionalInstructions.trim() !== ""
        ? { additionalInstructions: additionalInstructions.trim() }
        : {}),
    };

    const result = pickupRequestSchema.safeParse(candidate);
    if (!result.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join(".");
        if (nextErrors[key] === undefined) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      focusFirstInvalidRef.current = true;
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    submitInFlightRef.current = true;

    try {
      const data = await apiFetch<unknown>("/api/collection-requests/", {
        method: "POST",
        body: result.data,
        token: getAuthToken() ?? undefined,
      });

      const created = parseCreatedPickupRequest(data);
      if (created === null) {
        setSubmitBanner(
          "The server returned an unexpected response. Please try again.",
        );
        return;
      }

      setSuccess(created);
      toast.success("Pickup request created", {
        description: `Request number ${created.requestNumber}.`,
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          handleSessionExpired();
          return;
        }

        if (error.errors !== undefined && error.errors.length > 0) {
          const nextErrors: FieldErrors = {};
          let unmapped = false;
          for (const fieldError of error.errors) {
            if (isKnownErrorKey(fieldError.field)) {
              if (nextErrors[fieldError.field] === undefined) {
                nextErrors[fieldError.field] = fieldError.message;
              }
            } else {
              unmapped = true;
            }
          }
          setErrors(nextErrors);
          const mappedCount = Object.keys(nextErrors).length;
          if (mappedCount > 0) {
            focusFirstInvalidRef.current = true;
          }
          if (!unmapped && mappedCount > 0) {
            return;
          }
          setSubmitBanner(error.message);
          return;
        }

        setSubmitBanner(error.message);
        return;
      }

      setSubmitBanner(
        "We could not reach NUVYRA. Check your connection and try again.",
      );
    } finally {
      setIsSubmitting(false);
      submitInFlightRef.current = false;
    }
  }

  function startAnotherRequest() {
    setSuccess(null);
    setErrors({});
    setSubmitBanner(null);
    const key = `row-${nextRowId}`;
    nextRowId += 1;
    setRows([createBlankRow(key)]);
    setCollectionAreaId("");
    setPickupAddress("");
    setPreferredPickupDate("");
    setPreferredTimeSlot("");
    setAdditionalInstructions("");
  }

  // -------------------------------------------------------------------------
  // Success state
  // -------------------------------------------------------------------------

  if (success !== null) {
    return (
      <Card>
        <CardContent className="grid gap-5 p-6 text-center sm:p-8">
          <div
            ref={successPanelRef}
            tabIndex={-1}
            aria-labelledby="pickup-success-heading"
            className="grid gap-5 outline-none"
          >
            <span
              aria-hidden="true"
              className="mx-auto grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"
            >
              <svg
                aria-hidden="true"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="size-6"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m4.5 12.75 6 6 9-13.5"
                />
              </svg>
            </span>
            <div className="grid gap-1.5">
              <h2
                id="pickup-success-heading"
                className="font-heading text-2xl font-semibold text-card-foreground"
              >
                Pickup request created
              </h2>
              <p className="text-sm text-muted-foreground">
                Your request was submitted successfully.
              </p>
            </div>

            <dl className="mx-auto grid w-full max-w-sm gap-3 text-left">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/60 px-4 py-3">
                <dt className="text-sm text-muted-foreground">
                  Request number
                </dt>
                <dd className="text-sm font-semibold break-all text-foreground">
                  {success.requestNumber}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/60 px-4 py-3">
                <dt className="text-sm text-muted-foreground">Status</dt>
                <dd>
                  <Badge>{success.status}</Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/60 px-4 py-3">
                <dt className="text-sm text-muted-foreground">
                  Payment status
                </dt>
                <dd>
                  <Badge variant="outline">{success.paymentStatus}</Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/60 px-4 py-3">
                <dt className="text-sm text-muted-foreground">
                  Estimated collection fee
                </dt>
                <dd className="text-sm font-semibold text-foreground">
                  {formatCurrency(success.estimatedCollectionFee)}
                </dd>
              </div>
            </dl>

            <p className="text-xs text-muted-foreground">
              The fee above is the value NUVYRA calculated for this request.
            </p>

            <Button
              type="button"
              className="justify-self-center"
              onClick={startAnotherRequest}
            >
              Start another request
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // -------------------------------------------------------------------------
  // Form state
  // -------------------------------------------------------------------------

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      aria-busy={isSubmitting}
      className="grid gap-6"
    >
      {submitBanner ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {submitBanner}
        </div>
      ) : null}

      {/* Waste categories ------------------------------------------------ */}
      <Card>
        <CardHeader>
          <h2 className="font-heading text-base leading-snug font-medium text-card-foreground">
            Waste categories
          </h2>
          <p className="text-sm text-muted-foreground">
            Choose at least one category and enter an estimated weight for
            each.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4">
          {categoriesStatus === "loading" ? (
            <LoadPlaceholder label="waste categories" />
          ) : null}

          {categoriesStatus === "error" && categoriesError ? (
            <LoadFailure
              message={categoriesError}
              onRetry={() => void loadCategories()}
            />
          ) : null}

          {categoriesStatus === "ready" && categories.length === 0 ? (
            <p className="rounded-xl border border-border bg-background/60 px-4 py-3 text-sm text-muted-foreground">
              No waste categories are available right now.
            </p>
          ) : null}

          {categoriesStatus === "ready" && categories.length > 0 ? (
            <>
              {errors["wasteCategories"] ? (
                <p role="alert" className="text-sm text-destructive">
                  {errors["wasteCategories"]}
                </p>
              ) : null}

              <ul className="grid gap-4">
                {rows.map((row, index) => {
                  const categoryError =
                    errors[`wasteCategories.${index}.categoryId`];
                  const weightError =
                    errors[`wasteCategories.${index}.estimatedWeightKg`];
                  const descriptionError =
                    errors[`wasteCategories.${index}.description`];
                  const selectedCategory = categories.find(
                    (category) => category._id === row.categoryId,
                  );
                  const usedElsewhere = new Set(
                    rows
                      .filter((candidate) => candidate.key !== row.key)
                      .map((candidate) => candidate.categoryId)
                      .filter((id) => id.length > 0),
                  );
                  const isRowUploading = row.uploadStatus === "uploading";

                  return (
                    <li
                      key={row.key}
                      className="grid gap-4 rounded-xl border border-border bg-background/60 p-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-foreground">
                          {`Category ${index + 1}`}
                        </h3>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove category ${index + 1}`}
                          onClick={() => handleRemoveRow(row.key)}
                          disabled={
                            rows.length <= 1 || isSubmitting || isRowUploading
                          }
                        >
                          Remove
                        </Button>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2 sm:col-span-2">
                          <label
                            htmlFor={`cat-${row.key}-category`}
                            className="text-sm font-medium text-foreground"
                          >
                            Waste category
                          </label>
                          <select
                            id={`cat-${row.key}-category`}
                            className={selectClasses}
                            value={row.categoryId}
                            disabled={
                              isSubmitting ||
                              isRowUploading ||
                              categoriesStatus !== "ready"
                            }
                            aria-invalid={Boolean(categoryError)}
                            aria-describedby={
                              categoryError
                                ? `cat-${row.key}-category-error`
                                : undefined
                            }
                            onChange={(event) =>
                              handleCategoryChange(
                                row.key,
                                index,
                                event.target.value,
                              )
                            }
                          >
                            <option value="">Select a category</option>
                            {categories.map((category) => (
                              <option
                                key={category._id}
                                value={category._id}
                                disabled={usedElsewhere.has(category._id)}
                              >
                                {category.name}
                              </option>
                            ))}
                          </select>
                          <FormError
                            id={`cat-${row.key}-category-error`}
                            message={categoryError}
                          />
                          {selectedCategory?.description ? (
                            <p className="line-clamp-2 text-xs text-muted-foreground">
                              {selectedCategory.description}
                            </p>
                          ) : null}
                        </div>

                        <div className="grid gap-2">
                          <label
                            htmlFor={`cat-${row.key}-weight`}
                            className="text-sm font-medium text-foreground"
                          >
                            Estimated weight (kg)
                          </label>
                          <Input
                            id={`cat-${row.key}-weight`}
                            type="number"
                            inputMode="decimal"
                            step="any"
                            placeholder="e.g. 12.5"
                            value={row.weight}
                            disabled={isSubmitting || isRowUploading}
                            aria-invalid={Boolean(weightError)}
                            aria-describedby={
                              weightError
                                ? `cat-${row.key}-weight-error`
                                : selectedCategory
                                  ? `cat-${row.key}-weight-hint`
                                  : undefined
                            }
                            onChange={(event) =>
                              handleWeightChange(
                                row.key,
                                index,
                                event.target.value,
                              )
                            }
                          />
                          <FormError
                            id={`cat-${row.key}-weight-error`}
                            message={weightError}
                          />
                          {selectedCategory && !weightError ? (
                            <p
                              id={`cat-${row.key}-weight-hint`}
                              className="text-xs text-muted-foreground"
                            >
                              {`${formatCurrency(selectedCategory.pricePerKg)} per kg`}
                            </p>
                          ) : null}
                        </div>

                        <div className="grid gap-2">
                          <label
                            htmlFor={`cat-${row.key}-description`}
                            className="text-sm font-medium text-foreground"
                          >
                            Description (optional)
                          </label>
                          <textarea
                            id={`cat-${row.key}-description`}
                            className={textareaClasses}
                            rows={2}
                            maxLength={500}
                            placeholder="Optional notes about this waste"
                            value={row.description}
                            disabled={isSubmitting || isRowUploading}
                            aria-invalid={Boolean(descriptionError)}
                            aria-describedby={
                              descriptionError
                                ? `cat-${row.key}-description-error`
                                : undefined
                            }
                            onChange={(event) =>
                              handleDescriptionChange(
                                row.key,
                                index,
                                event.target.value,
                              )
                            }
                          />
                          <FormError
                            id={`cat-${row.key}-description-error`}
                            message={descriptionError}
                          />
                        </div>

                        <div className="grid gap-2 sm:col-span-2">
                          <label
                            htmlFor={`cat-${row.key}-image`}
                            className="text-sm font-medium text-foreground"
                          >
                            Waste image (optional)
                          </label>
                          <Input
                            key={`image-${row.key}-${row.fileEpoch}`}
                            id={`cat-${row.key}-image`}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            disabled={isSubmitting || isRowUploading}
                            aria-describedby={`cat-${row.key}-image-status`}
                            onChange={(event) =>
                              handleFileChange(row.key, event)
                            }
                          />
                          <p className="text-xs text-muted-foreground">
                            JPEG, PNG, WebP or GIF, up to 5 MB.
                          </p>
                          <div
                            id={`cat-${row.key}-image-status`}
                            aria-live="polite"
                            className="grid gap-2"
                          >
                            {row.uploadStatus === "uploading" ? (
                              <p role="status" className="text-sm text-muted-foreground">
                                Uploading image…
                              </p>
                            ) : null}
                            {row.uploadStatus === "uploaded" ? (
                              <div className="grid justify-items-start gap-2">
                                <p role="status" className="text-sm text-primary">
                                  Image uploaded.
                                </p>
                                {row.imageReference ? (
                                  <Image
                                    src={row.imageReference}
                                    alt="Uploaded waste image preview"
                                    width={480}
                                    height={320}
                                    unoptimized
                                    className="max-h-48 w-auto max-w-full rounded-lg border object-contain"
                                  />
                                ) : null}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  disabled={isSubmitting}
                                  onClick={() => handleClearImage(row.key)}
                                >
                                  Remove image
                                </Button>
                              </div>
                            ) : null}
                            {row.uploadStatus === "error" && row.uploadError ? (
                              <div
                                role="alert"
                                className="grid justify-items-start gap-2"
                              >
                                <p className="text-sm text-destructive">
                                  {row.uploadError}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isSubmitting || isRowUploading}
                                    onClick={() => handleRetryUpload(row.key)}
                                  >
                                    Try again
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={isSubmitting || isRowUploading}
                                    onClick={() => handleClearImage(row.key)}
                                  >
                                    Remove image
                                  </Button>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddRow}
                  disabled={
                    isSubmitting ||
                    categories.length === 0 ||
                    rows.length >= categories.length
                  }
                >
                  Add category
                </Button>
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      {/* Pickup details -------------------------------------------------- */}
      <Card>
        <CardHeader>
          <h2 className="font-heading text-base leading-snug font-medium text-card-foreground">
            Pickup details
          </h2>
          <p className="text-sm text-muted-foreground">
            Where should the collection happen, and when?
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {areasStatus === "loading" ? (
            <div className="sm:col-span-2">
              <LoadPlaceholder label="collection areas" />
            </div>
          ) : null}

          {areasStatus === "error" && areasError ? (
            <div className="sm:col-span-2">
              <LoadFailure
                message={areasError}
                onRetry={() => void loadAreas()}
              />
            </div>
          ) : null}

          {areasStatus === "ready" ? (
            <div className="grid gap-2 sm:col-span-2">
              <label
                htmlFor="field-area"
                className="text-sm font-medium text-foreground"
              >
                Collection area
              </label>
              <select
                id="field-area"
                className={selectClasses}
                value={collectionAreaId}
                disabled={isSubmitting || areas.length === 0}
                aria-invalid={Boolean(errors["collectionAreaId"])}
                aria-describedby={
                  errors["collectionAreaId"]
                    ? "field-area-error"
                    : undefined
                }
                onChange={(event) => handleAreaChange(event.target.value)}
              >
                <option value="">Select a collection area</option>
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {`${area.name}, ${area.city}`}
                  </option>
                ))}
              </select>
              <FormError
                id="field-area-error"
                message={errors["collectionAreaId"]}
              />
              {areas.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No collection areas are available right now.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-2 sm:col-span-2">
            <label
              htmlFor="field-address"
              className="text-sm font-medium text-foreground"
            >
              Pickup address
            </label>
            <Input
              id="field-address"
              type="text"
              maxLength={500}
              autoComplete="street-address"
              placeholder="Street, landmark, city"
              value={pickupAddress}
              disabled={isSubmitting}
              aria-invalid={Boolean(errors["pickupAddress"])}
              aria-describedby={
                errors["pickupAddress"] ? "field-address-error" : undefined
              }
              onChange={(event) => handleAddressChange(event.target.value)}
            />
            <FormError
              id="field-address-error"
              message={errors["pickupAddress"]}
            />
          </div>

          <div className="grid gap-2">
            <label
              htmlFor="field-date"
              className="text-sm font-medium text-foreground"
            >
              Preferred pickup date
            </label>
            <Input
              id="field-date"
              type="date"
              min={todayIso ?? undefined}
              value={preferredPickupDate}
              disabled={isSubmitting}
              aria-invalid={Boolean(errors["preferredPickupDate"])}
              aria-describedby={
                errors["preferredPickupDate"]
                  ? "field-date-error"
                  : "field-date-hint"
              }
              onChange={(event) => handleDateChange(event.target.value)}
            />
            <FormError
              id="field-date-error"
              message={errors["preferredPickupDate"]}
            />
            {!errors["preferredPickupDate"] ? (
              <p id="field-date-hint" className="text-xs text-muted-foreground">
                Choose today or a future date.
              </p>
            ) : null}
          </div>

          <div className="grid gap-2">
            <label
              htmlFor="field-slot"
              className="text-sm font-medium text-foreground"
            >
              Preferred time slot
            </label>
            <Input
              id="field-slot"
              type="text"
              maxLength={100}
              placeholder="Enter your preferred time"
              value={preferredTimeSlot}
              disabled={isSubmitting}
              aria-invalid={Boolean(errors["preferredTimeSlot"])}
              aria-describedby={
                errors["preferredTimeSlot"] ? "field-slot-error" : undefined
              }
              onChange={(event) => handleSlotChange(event.target.value)}
            />
            <FormError
              id="field-slot-error"
              message={errors["preferredTimeSlot"]}
            />
          </div>
        </CardContent>
      </Card>

      {/* Additional instructions ----------------------------------------- */}
      <Card>
        <CardHeader>
          <h2 className="font-heading text-base leading-snug font-medium text-card-foreground">
            Additional instructions
          </h2>
          <p className="text-sm text-muted-foreground">
            Optional details that can help with the pickup.
          </p>
        </CardHeader>
        <CardContent className="grid gap-2">
          <label
            htmlFor="field-instructions"
            className="text-sm font-medium text-foreground"
          >
            Notes (optional)
          </label>
          <textarea
            id="field-instructions"
            className={textareaClasses}
            rows={4}
            maxLength={1000}
            placeholder="Anything else we should know"
            value={additionalInstructions}
            disabled={isSubmitting}
            aria-invalid={Boolean(errors["additionalInstructions"])}
            aria-describedby={
              errors["additionalInstructions"]
                ? "field-instructions-error"
                : undefined
            }
            onChange={(event) => handleInstructionsChange(event.target.value)}
          />
          <FormError
            id="field-instructions-error"
            message={errors["additionalInstructions"]}
          />
        </CardContent>
      </Card>

      {/* Estimate and submit --------------------------------------------- */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-secondary/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            Estimated total fee
          </p>
          <p
            aria-live="polite"
            className="text-xl font-semibold text-foreground"
          >
            {formatCurrency(roundedEstimate)}
          </p>
          <p className="text-xs text-muted-foreground">
            Estimate only, based on your estimated weights. NUVYRA calculates
            the actual fee.
          </p>
        </div>
        <Button
          type="submit"
          className="w-full sm:w-auto"
          disabled={submitDisabled}
        >
          {isSubmitting ? "Submitting…" : "Submit request"}
        </Button>
      </div>
    </form>
  );
}

/** Server-side `errors[].field` keys this form can render inline. */
function isKnownErrorKey(field: string): boolean {
  if (
    field === "collectionAreaId" ||
    field === "pickupAddress" ||
    field === "preferredPickupDate" ||
    field === "preferredTimeSlot" ||
    field === "additionalInstructions" ||
    field === "wasteCategories"
  ) {
    return true;
  }
  return /^wasteCategories\.\d+\.(categoryId|estimatedWeightKg|description|imageReference)$/.test(
    field,
  );
}
