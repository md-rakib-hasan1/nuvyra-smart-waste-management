"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, ComponentProps, FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { AuthRole } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { saveAuthToken } from "@/lib/auth-storage";

interface LoginFormValues {
  email: string;
  password: string;
}

type LoginField = keyof LoginFormValues;
type LoginFormErrors = Partial<Record<LoginField, string>>;

const dashboardDestinations: Record<AuthRole, string> = {
  customer: "/dashboard",
  operator: "/operator/dashboard",
  admin: "/admin/dashboard",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseAuthResponse(
  data: unknown,
): { token: string; role: AuthRole } | null {
  if (!isRecord(data) || typeof data.token !== "string" || !data.token) {
    return null;
  }

  if (!isRecord(data.user)) {
    return null;
  }

  const { role } = data.user;
  if (role !== "customer" && role !== "operator" && role !== "admin") {
    return null;
  }

  return { token: data.token, role };
}

/**
 * Validates GET `/api/auth/get-session` data, which returns `null` or
 * `{ session: { token, ... }, user: { role, ... } }`. Returns `null` for a
 * missing session, an empty/non-string token, or an unknown role.
 */
function parseSessionResponse(
  data: unknown,
): { token: string; role: AuthRole } | null {
  if (!isRecord(data) || !isRecord(data.session) || !isRecord(data.user)) {
    return null;
  }

  const { token } = data.session;
  if (typeof token !== "string" || token.trim().length === 0) {
    return null;
  }

  const { role } = data.user;
  if (role !== "customer" && role !== "operator" && role !== "admin") {
    return null;
  }

  return { token, role };
}

/** True only for an absolute `https://accounts.google.com/...` URL. */
function isGoogleAuthorizationUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "accounts.google.com";
  } catch {
    return false;
  }
}

/**
 * Friendly copy for OAuth `?error=` redirect codes. Never surfaces raw
 * `error_description` or other server-provided details.
 */
function describeOAuthError(code: string): string {
  switch (code) {
    case "access_denied":
      return "You cancelled Google sign-in. Choose Continue with Google to try again.";
    case "state_not_found":
    case "state_mismatch":
      return "Your Google sign-in session expired or was interrupted. Please try again.";
    default:
      return "Google sign-in did not complete. Please try again.";
  }
}

function validateEmail(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Email is required";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return "Please provide a valid email address";
  }
  return undefined;
}

interface FieldProps extends ComponentProps<typeof Input> {
  id: string;
  label: string;
  error?: string;
}

function Field({ id, label, error, type, ...inputProps }: FieldProps) {
  const errorId = `${id}-error`;
  const commonProps = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? errorId : undefined,
    ...inputProps,
  };

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {type === "password" ? (
        <PasswordInput {...commonProps} />
      ) : (
        <Input type={type} {...commonProps} />
      )}
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface LoginFormProps {
  /** Value of the `?google=` query parameter after an OAuth redirect. */
  google?: string;
  /** Value of the `?error=` query parameter from a failed OAuth redirect. */
  error?: string;
}

export function LoginForm({ google, error }: LoginFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<LoginFormValues>({
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState<LoginFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const oauthCallbackHandledRef = useRef(false);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const field = event.target.name as LoginField;
    const value = event.target.value;

    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) =>
      previous[field] ? { ...previous, [field]: undefined } : previous,
    );
  }

  async function submitForm() {
    setIsSubmitting(true);

    try {
      const data = await apiFetch("/api/auth/sign-in/email", {
        method: "POST",
        body: {
          email: values.email.trim(),
          password: values.password,
        },
      });

      const auth = parseAuthResponse(data);
      if (!auth) {
        toast.error("Sign-in failed", {
          description:
            "The server returned an unexpected response. Please try again.",
        });
        return;
      }

      if (!saveAuthToken(auth.token)) {
        toast.error("Sign-in failed", {
          description:
            "Your browser could not save your session. Check your storage settings and try again.",
        });
        return;
      }

      toast.success("Signed in", {
        description: "Welcome back.",
      });
      router.push(dashboardDestinations[auth.role]);
    } catch (error) {
      if (error instanceof ApiError) {
        toast.error("Sign-in failed", {
          description: error.errors?.length
            ? error.errors
                .map((fieldError) => fieldError.message)
                .join(" ")
            : error.message,
        });
      } else {
        toast.error("Sign-in failed", {
          description:
            "We could not reach NUVYRA. Check your connection and try again.",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const nextErrors: LoginFormErrors = {
      email: validateEmail(values.email),
      password: values.password ? undefined : "Password is required",
    };

    if (Object.values(nextErrors).some((message) => message !== undefined)) {
      setErrors(nextErrors);

      const firstInvalidField = (["email", "password"] as const).find(
        (field) => nextErrors[field],
      );
      if (firstInvalidField) {
        document.getElementById(firstInvalidField)?.focus();
      }
      return;
    }

    setErrors({});
    void submitForm();
  }

  async function handleGoogleSignIn() {
    if (isGoogleLoading || isSubmitting) {
      return;
    }

    setIsGoogleLoading(true);

    try {
      const data = await apiFetch("/api/auth/sign-in/social", {
        method: "POST",
        body: {
          provider: "google",
          callbackURL: `${window.location.origin}/login?google=success`,
          errorCallbackURL: `${window.location.origin}/login`,
        },
        credentials: "include",
      });

      const url =
        isRecord(data) && typeof data.url === "string" ? data.url : null;
      if (!url || !isGoogleAuthorizationUrl(url)) {
        toast.error("Google sign-in failed", {
          description:
            "The server returned an unexpected response. Please try again.",
        });
        return;
      }

      window.location.assign(url);
    } catch (error) {
      if (error instanceof ApiError) {
        toast.error("Google sign-in failed", {
          description: error.errors?.length
            ? error.errors
                .map((fieldError) => fieldError.message)
                .join(" ")
            : error.message,
        });
      } else {
        toast.error("Google sign-in failed", {
          description:
            "We could not reach NUVYRA. Check your connection and try again.",
        });
      }
    } finally {
      setIsGoogleLoading(false);
    }
  }

  useEffect(() => {
    if (google !== "success" && !error) {
      return;
    }
    // Run at most once per mount, even when React Strict Mode re-invokes
    // the effect in development.
    if (oauthCallbackHandledRef.current) {
      return;
    }
    oauthCallbackHandledRef.current = true;

    if (error) {
      toast.error("Google sign-in failed", {
        description: describeOAuthError(error),
      });
      return;
    }

    async function completeGoogleSignIn() {
      try {
        const data = await apiFetch("/api/auth/get-session", {
          method: "GET",
          credentials: "include",
        });

        const auth = parseSessionResponse(data);
        if (!auth) {
          toast.error("Google sign-in failed", {
            description:
              "Your Google session could not be verified. Please try again.",
          });
          return;
        }

        if (!saveAuthToken(auth.token)) {
          toast.error("Google sign-in failed", {
            description:
              "Your browser could not save your session. Check your storage settings and try again.",
          });
          return;
        }

        toast.success("Signed in", {
          description: "Welcome back.",
        });
        router.push(dashboardDestinations[auth.role]);
      } catch (requestError) {
        if (requestError instanceof ApiError) {
          toast.error("Google sign-in failed", {
            description:
              "We could not verify your Google sign-in. Please try again.",
          });
        } else {
          toast.error("Google sign-in failed", {
            description:
              "We could not reach NUVYRA. Check your connection and try again.",
          });
        }
      }
    }

    void completeGoogleSignIn();
  }, [google, error, router]);

  return (
    <Card className="border-border/75">
      <CardContent className="p-6">
        <form
          onSubmit={handleSubmit}
          noValidate
          aria-busy={isSubmitting || isGoogleLoading}
          className="grid gap-4"
        >
          <Field
            id="email"
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            disabled={isSubmitting}
            value={values.email}
            error={errors.email}
            onChange={handleChange}
          />
          <Field
            id="password"
            name="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            disabled={isSubmitting}
            value={values.password}
            error={errors.password}
            onChange={handleChange}
          />
          <Button
            type="submit"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Signing in…" : "Sign in"}
          </Button>

          <div className="relative" aria-hidden="true">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs font-medium tracking-[0.14em] uppercase">
              <span className="bg-card px-2 text-muted-foreground">or</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full gap-2"
            disabled={isGoogleLoading || isSubmitting}
            aria-busy={isGoogleLoading}
            onClick={handleGoogleSignIn}
          >
            <svg
              viewBox="0 0 48 48"
              className="size-5 shrink-0"
              aria-hidden="true"
              focusable="false"
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            {isGoogleLoading ? "Redirecting to Google…" : "Continue with Google"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
