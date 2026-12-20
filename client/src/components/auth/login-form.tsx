"use client";

import { useState } from "react";
import type { ChangeEvent, ComponentProps, FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { AuthRole } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

export function LoginForm() {
  const router = useRouter();
  const [values, setValues] = useState<LoginFormValues>({
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState<LoginFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  return (
    <Card className="border-border/75">
      <CardContent className="p-6">
        <form
          onSubmit={handleSubmit}
          noValidate
          aria-busy={isSubmitting}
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
        </form>
      </CardContent>
    </Card>
  );
}
