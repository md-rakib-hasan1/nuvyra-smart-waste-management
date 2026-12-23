"use client";

import { useState } from "react";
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

interface RegisterFormValues {
  name: string;
  email: string;
  password: string;
  phoneNumber: string;
}

type RegisterField = keyof RegisterFormValues;
type RegisterFormErrors = Partial<Record<RegisterField, string>>;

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

function validateName(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Full name is required";
  }
  if (trimmed.length < 2) {
    return "Full name must be at least 2 characters";
  }
  if (trimmed.length > 100) {
    return "Full name cannot exceed 100 characters";
  }
  return undefined;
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

function validatePassword(value: string): string | undefined {
  if (!value) {
    return "Password is required";
  }
  if (value.length < 8) {
    return "Password must be at least 8 characters";
  }
  if (value.length > 128) {
    return "Password cannot exceed 128 characters";
  }
  return undefined;
}

function validatePhoneNumber(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Phone number is required";
  }
  if (trimmed.length < 7) {
    return "Phone number must be at least 7 characters";
  }
  if (trimmed.length > 25) {
    return "Phone number cannot exceed 25 characters";
  }
  if (!/^\+?[0-9\s()-]+$/.test(trimmed)) {
    return "Please provide a valid phone number";
  }

  const digitCount = trimmed.replace(/\D/g, "").length;
  if (digitCount < 7 || digitCount > 15) {
    return "Phone number must contain between 7 and 15 digits";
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

export function RegisterForm() {
  const router = useRouter();
  const [values, setValues] = useState<RegisterFormValues>({
    name: "",
    email: "",
    password: "",
    phoneNumber: "",
  });
  const [errors, setErrors] = useState<RegisterFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const field = event.target.name as RegisterField;
    const value = event.target.value;

    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) =>
      previous[field] ? { ...previous, [field]: undefined } : previous,
    );
  }

  async function submitForm() {
    setIsSubmitting(true);

    try {
      const data = await apiFetch("/api/auth/sign-up/email", {
        method: "POST",
        body: {
          name: values.name.trim(),
          email: values.email.trim(),
          password: values.password,
          phoneNumber: values.phoneNumber.trim(),
        },
      });

      const auth = parseAuthResponse(data);
      if (!auth) {
        toast.error("Registration failed", {
          description:
            "The server returned an unexpected response. Please try again.",
        });
        return;
      }

      if (!saveAuthToken(auth.token)) {
        toast.error("Registration failed", {
          description:
            "Your browser could not save your session. Check your storage settings and try again.",
        });
        return;
      }

      toast.success("Account created", {
        description: "Welcome to NUVYRA.",
      });
      router.push(dashboardDestinations[auth.role]);
    } catch (error) {
      if (error instanceof ApiError) {
        toast.error("Registration failed", {
          description: error.errors?.length
            ? error.errors
                .map((fieldError) => fieldError.message)
                .join(" ")
            : error.message,
        });
      } else {
        toast.error("Registration failed", {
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

    const nextErrors: RegisterFormErrors = {
      name: validateName(values.name),
      email: validateEmail(values.email),
      password: validatePassword(values.password),
      phoneNumber: validatePhoneNumber(values.phoneNumber),
    };

    if (Object.values(nextErrors).some((message) => message !== undefined)) {
      setErrors(nextErrors);

      const firstInvalidField = (
        ["name", "email", "password", "phoneNumber"] as const
      ).find((field) => nextErrors[field]);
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
            id="name"
            name="name"
            label="Full Name"
            type="text"
            autoComplete="name"
            disabled={isSubmitting}
            value={values.name}
            error={errors.name}
            onChange={handleChange}
          />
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
            autoComplete="new-password"
            disabled={isSubmitting}
            value={values.password}
            error={errors.password}
            onChange={handleChange}
          />
          <Field
            id="phoneNumber"
            name="phoneNumber"
            label="Phone Number"
            type="tel"
            autoComplete="tel"
            disabled={isSubmitting}
            value={values.phoneNumber}
            error={errors.phoneNumber}
            onChange={handleChange}
          />
          <Button
            type="submit"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Creating account…" : "Create account"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
