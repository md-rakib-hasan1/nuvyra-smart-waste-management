"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, ComponentProps, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { getInitials } from "@/components/dashboard/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

// ---------------------------------------------------------------------------
// Types and constants (contracts verified against the backend source)
// ---------------------------------------------------------------------------

/**
 * The authenticated customer as returned by `GET /api/auth/get-session`
 * (Better Auth `parseUserOutput`: `isActive` is `returned: false` and is
 * therefore never present).
 */
interface ProfileUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  emailVerified: boolean;
  phoneNumber: string;
  createdAt: string | null;
  role: "customer" | "operator" | "admin";
}

type ProfileField = "name" | "phoneNumber";
type ProfileFormErrors = Partial<Record<ProfileField, string>>;
type LoadStatus = "loading" | "ready" | "error";
type UploadStatus = "idle" | "uploading" | "error";

const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];
const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024;

// ---------------------------------------------------------------------------
// Validation â€” mirrors the backend schemas this repository actually uses:
// - name: `customerRegistrationSchema.shape.name` (trim, 2-100)
// - phoneNumber: `createOperatorSchema.shape.phoneNumber` (trim, <=25,
//   `^\+?[0-9\s()-]+$`, 7-15 digits), additionally allowing an empty value
//   because the Better Auth user `phoneNumber` field is optional.
// `POST /api/auth/update-user` imposes no further constraints of its own.
// ---------------------------------------------------------------------------

const profileUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name cannot exceed 100 characters"),
    phoneNumber: z
      .string()
      .trim()
      .max(25, "Phone number cannot exceed 25 characters")
      .refine(
        (value) => value === "" || value.length >= 7,
        "Phone number must be at least 7 characters",
      )
      .refine(
        (value) => value === "" || /^\+?[0-9\s()-]+$/.test(value),
        "Please provide a valid phone number",
      )
      .refine(
        (value) => {
          if (value === "") {
            return true;
          }
          const digitCount = value.replace(/\D/g, "").length;
          return digitCount >= 7 && digitCount <= 15;
        },
        "Phone number must contain between 7 and 15 digits",
      ),
  })
  .strict();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Strictly validates `GET /api/auth/get-session` user data. */
function parseProfileUser(data: unknown): ProfileUser | null {
  if (!isRecord(data) || !isRecord(data.user)) {
    return null;
  }

  const { id, name, email, image, emailVerified, phoneNumber, createdAt, role } =
    data.user;
  if (
    typeof id !== "string" ||
    id.trim().length === 0 ||
    typeof name !== "string" ||
    name.trim().length === 0 ||
    typeof email !== "string" ||
    email.trim().length === 0
  ) {
    return null;
  }

  if (role !== "customer" && role !== "operator" && role !== "admin") {
    return null;
  }

  return {
    id,
    name,
    email,
    image: typeof image === "string" && image.trim().length > 0 ? image : null,
    emailVerified: emailVerified === true,
    phoneNumber: typeof phoneNumber === "string" ? phoneNumber : "",
    createdAt:
      typeof createdAt === "string" && createdAt.length > 0 ? createdAt : null,
    role,
  };
}

function formatMemberSince(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

function describeLoadError(error: unknown): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  return "We could not reach NUVYRA. Check your connection and try again.";
}

/** Fallback copy for non-JSON upload errors (mirrors server messages). */
function describeUploadError(status: number): string {
  if (status === 413) {
    return "Image must be 5 MB or smaller";
  }
  if (status === 403) {
    return "You do not have permission to upload this image type";
  }
  if (status === 503) {
    return "Image uploads are not configured";
  }
  return "The image upload failed. Please try again";
}

// ---------------------------------------------------------------------------
// Presentational helpers
// ---------------------------------------------------------------------------

interface FieldProps extends ComponentProps<typeof Input> {
  id: string;
  label: string;
  error?: string;
}

function Field({ id, label, error, ...inputProps }: FieldProps) {
  const errorId = `${id}-error`;

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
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
      className="grid gap-4 rounded-xl border border-destructive/40 bg-destructive/5 p-6"
    >
      <div className="grid gap-1.5">
        <h2 className="text-base font-semibold text-foreground">
          We could not load your profile
        </h2>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Profile form
// ---------------------------------------------------------------------------

export function ProfileForm() {
  const router = useRouter();

  const [loadStatus, setLoadStatus] = useState<LoadStatus>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);

  const loadInFlightRef = useRef<Promise<void> | null>(null);
  const submitInFlightRef = useRef(false);
  const uploadInFlightRef = useRef(false);
  const sessionExpiredRef = useRef(false);
  /** Last selected file, kept so a failed upload can be retried. */
  const pendingFileRef = useRef<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSessionExpired = useCallback(() => {
    if (sessionExpiredRef.current) {
      return;
    }
    sessionExpiredRef.current = true;
    clearAuthToken();
    toast.error("Session expired", {
      description: "Please sign in again.",
    });
    router.replace("/login");
  }, [router]);

  /** Re-reads `GET /api/auth/get-session` so displayed data reflects the server. */
  const refreshProfile = useCallback(async (): Promise<boolean> => {
    try {
      const token = getAuthToken();
      if (!token) {
        handleSessionExpired();
        return false;
      }

      const data = await apiFetch<unknown>("/api/auth/get-session", { token });
      const next = parseProfileUser(data);
      if (!next) {
        handleSessionExpired();
        return false;
      }

      setUser(next);
      window.dispatchEvent(
        new CustomEvent("nuvyra:profile-updated", {
          detail: { name: next.name, image: next.image },
        }),
      );
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        handleSessionExpired();
        return false;
      }
      // The mutation itself already succeeded; keep the current display.
      return false;
    }
  }, [handleSessionExpired]);

  const loadProfile = useCallback(async () => {
    setLoadStatus("loading");
    setLoadError(null);

    try {
      const token = getAuthToken();
      if (!token) {
        handleSessionExpired();
        return;
      }

      const data = await apiFetch<unknown>("/api/auth/get-session", { token });
      const next = parseProfileUser(data);
      if (!next) {
        // Authoritative null/invalid session: drop the stale token.
        handleSessionExpired();
        return;
      }

      setUser(next);
      setName(next.name);
      setPhoneNumber(next.phoneNumber);
      setErrors({});
      setLoadStatus("ready");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        handleSessionExpired();
        return;
      }
      setLoadStatus("error");
      setLoadError(describeLoadError(error));
    }
  }, [handleSessionExpired]);

  useEffect(() => {
    // Reuse the in-flight load so Strict Mode's second effect run (and any
    // duplicate trigger) awaits the same single request.
    let pending = loadInFlightRef.current;
    if (!pending) {
      pending = loadProfile();
      loadInFlightRef.current = pending;
    }
    void pending.then(() => {
      loadInFlightRef.current = null;
    });
  }, [loadProfile]);

  function handleNameChange(event: ChangeEvent<HTMLInputElement>) {
    setName(event.target.value);
    setErrors((previous) =>
      previous.name ? { ...previous, name: undefined } : previous,
    );
  }

  function handlePhoneNumberChange(event: ChangeEvent<HTMLInputElement>) {
    setPhoneNumber(event.target.value);
    setErrors((previous) =>
      previous.phoneNumber
        ? { ...previous, phoneNumber: undefined }
        : previous,
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitInFlightRef.current || isSubmitting || !user) {
      return;
    }

    const result = profileUpdateSchema.safeParse({ name, phoneNumber });
    if (!result.success) {
      const nextErrors: ProfileFormErrors = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join(".");
        if ((key === "name" || key === "phoneNumber") && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);

      if (nextErrors.name) {
        document.getElementById("profile-name")?.focus();
      } else if (nextErrors.phoneNumber) {
        document.getElementById("profile-phone")?.focus();
      }
      return;
    }

    // Only send fields that actually changed: Better Auth rejects an empty
    // update ("No fields to update") and never accepts `email` (400).
    const payload: { name?: string; phoneNumber?: string } = {};
    if (result.data.name !== user.name.trim()) {
      payload.name = result.data.name;
    }
    if (result.data.phoneNumber !== user.phoneNumber.trim()) {
      payload.phoneNumber = result.data.phoneNumber;
    }
    if (Object.keys(payload).length === 0) {
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    submitInFlightRef.current = true;

    try {
      await apiFetch("/api/auth/update-user", {
        method: "POST",
        body: payload,
        token: getAuthToken() ?? undefined,
      });

      toast.success("Profile updated", {
        description: "Your changes were saved.",
      });
      await refreshProfile();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          handleSessionExpired();
          return;
        }
        toast.error("Could not save profile", {
          description:
            error.message.trim().length > 0
              ? error.message
              : "Your changes could not be saved. Please try again.",
        });
      } else {
        toast.error("Could not save profile", {
          description:
            "We could not reach NUVYRA. Check your connection and try again.",
        });
      }
    } finally {
      setIsSubmitting(false);
      submitInFlightRef.current = false;
    }
  }

  async function uploadProfileImage(file: File): Promise<void> {
    if (uploadInFlightRef.current) {
      return;
    }
    uploadInFlightRef.current = true;
    pendingFileRef.current = file;
    setUploadStatus("uploading");
    setUploadError(null);

    try {
      const token = getAuthToken();
      if (!token) {
        handleSessionExpired();
        return;
      }

      const apiBaseUrl =
        process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000";
      // Raw fetch + FormData for multipart (apiFetch only sends JSON).
      // `purpose=profile-image` is the exact backend value; the server also
      // stores the returned URL on the user record for this purpose.
      const formData = new FormData();
      formData.append("purpose", "profile-image");
      formData.append("image", file);

      const response = await fetch(new URL("/api/uploads/images", apiBaseUrl), {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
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

      setUploadStatus("idle");
      setUploadError(null);
      pendingFileRef.current = null;
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      toast.success("Profile photo updated", {
        description: "Your new photo is now in use.",
      });
      // Re-read the session so the avatar reflects the stored image.
      await refreshProfile();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        handleSessionExpired();
        return;
      }
      setUploadStatus("error");
      setUploadError(
        error instanceof ApiError && error.message.trim().length > 0
          ? error.message
          : "We could not reach NUVYRA. Check your connection and try again.",
      );
    } finally {
      uploadInFlightRef.current = false;
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file || uploadInFlightRef.current) {
      return;
    }

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      pendingFileRef.current = file;
      setUploadStatus("error");
      setUploadError("Choose a JPEG, PNG, WebP or GIF image.");
      return;
    }

    if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
      pendingFileRef.current = file;
      setUploadStatus("error");
      setUploadError("Image must be 5 MB or smaller");
      return;
    }

    void uploadProfileImage(file);
  }

  function handleRetryUpload() {
    const file = pendingFileRef.current;
    if (!file || uploadInFlightRef.current) {
      return;
    }
    void uploadProfileImage(file);
  }

  function handleClearUpload() {
    if (uploadInFlightRef.current) {
      return;
    }
    pendingFileRef.current = null;
    setUploadStatus("idle");
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  // -------------------------------------------------------------------------
  // Loading and error states
  // -------------------------------------------------------------------------

  if (loadStatus === "loading") {
    return (
      <div role="status" aria-live="polite" className="grid gap-6">
        <span className="sr-only">Loading your profileâ€¦</span>
        <Card>
          <CardContent className="grid gap-4">
            <Skeleton className="size-20 rounded-full" />
            <Skeleton className="h-10 w-full max-w-sm" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-36" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loadStatus === "error") {
    return (
      <LoadFailure
        message={
          loadError ?? "Your profile could not be loaded. Please try again."
        }
        onRetry={() => void loadProfile()}
      />
    );
  }

  if (!user) {
    return null;
  }

  // -------------------------------------------------------------------------
  // Ready state
  // -------------------------------------------------------------------------

  const memberSince = user.createdAt ? formatMemberSince(user.createdAt) : null;
  const isDirty =
    name.trim() !== user.name.trim() ||
    phoneNumber.trim() !== user.phoneNumber.trim();

  return (
    <div className="grid gap-6">
      {/* Profile photo --------------------------------------------------- */}
      <Card>
        <CardHeader>
          <h2 className="font-heading text-base leading-snug font-medium text-card-foreground">
            Profile photo
          </h2>
          <p className="text-sm text-muted-foreground">
            Optional. JPEG, PNG, WebP or GIF, up to 5 MB.
          </p>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {user.image ? (
              // External avatar URL (Cloudinary or provider); configuring
              // next/image remote patterns is outside this task's scope.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.image}
                alt=""
                className="size-20 shrink-0 rounded-full border border-border object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="grid size-20 shrink-0 place-items-center rounded-full bg-secondary text-xl font-semibold text-secondary-foreground"
              >
                {getInitials(user.name, user.email)}
              </span>
            )}

            <div className="grid min-w-0 flex-1 gap-2">
              <label
                htmlFor="profile-photo"
                className="text-sm font-medium text-foreground"
              >
                Choose a new photo
              </label>
              <Input
                id="profile-photo"
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                disabled={isSubmitting || uploadStatus === "uploading"}
                aria-describedby="profile-photo-status"
                onChange={handleFileChange}
              />
              <div
                id="profile-photo-status"
                aria-live="polite"
                className="grid gap-2"
              >
                {uploadStatus === "uploading" ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    Uploading photoâ€¦
                  </p>
                ) : null}
                {uploadStatus === "error" && uploadError ? (
                  <div
                    role="alert"
                    className="grid justify-items-start gap-2"
                  >
                    <p className="text-sm text-destructive">{uploadError}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={handleRetryUpload}
                      >
                        Try again
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={handleClearUpload}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Profile information --------------------------------------------- */}
      <Card>
        <CardHeader>
          <h2 className="font-heading text-base leading-snug font-medium text-card-foreground">
            Profile information
          </h2>
          <p className="text-sm text-muted-foreground">
            Update the contact details tied to your account.
          </p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit}
            noValidate
            aria-busy={isSubmitting}
            className="grid gap-4"
          >
            <Field
              id="profile-name"
              name="name"
              label="Full name"
              type="text"
              autoComplete="name"
              maxLength={100}
              disabled={isSubmitting}
              value={name}
              error={errors.name}
              onChange={handleNameChange}
            />
            <Field
              id="profile-phone"
              name="phoneNumber"
              label="Phone number"
              type="tel"
              autoComplete="tel"
              maxLength={25}
              disabled={isSubmitting}
              value={phoneNumber}
              error={errors.phoneNumber}
              onChange={handlePhoneNumberChange}
            />

            <div className="grid gap-3 border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-foreground">
                Account details
              </h3>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1 rounded-lg border border-border bg-background/60 px-4 py-3">
                  <dt className="text-xs text-muted-foreground">Email</dt>
                  <dd className="flex flex-wrap items-center gap-2 text-sm font-medium break-all text-foreground">
                    {user.email}
                    <Badge variant="outline">
                      {user.emailVerified ? "Verified" : "Unverified"}
                    </Badge>
                  </dd>
                </div>
                <div className="grid gap-1 rounded-lg border border-border bg-background/60 px-4 py-3">
                  <dt className="text-xs text-muted-foreground">Role</dt>
                  <dd>
                    <Badge>{user.role === "admin" ? "Admin" : user.role === "operator" ? "Operator" : "Customer"}</Badge>
                  </dd>
                </div>
                {memberSince ? (
                  <div className="grid gap-1 rounded-lg border border-border bg-background/60 px-4 py-3 sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">
                      Member since
                    </dt>
                    <dd className="text-sm font-medium text-foreground">
                      {memberSince}
                    </dd>
                  </div>
                ) : null}
              </dl>
              <p className="text-xs text-muted-foreground">
                The email address cannot be changed here.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                {isDirty ? "You have unsaved changes." : "No changes yet."}
              </p>
              <Button
                type="submit"
                disabled={isSubmitting || !isDirty}
                className="w-full sm:w-auto"
              >
                {isSubmitting ? "Savingâ€¦" : "Save changes"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

