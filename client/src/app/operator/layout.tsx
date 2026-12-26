"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import type { DashboardNavItem } from "@/components/dashboard/sidebar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import type { AuthRole } from "@/components/layout/navbar";

interface OperatorSessionUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: AuthRole;
}

type GuardState =
  | { status: "verifying" }
  | { status: "ready"; user: OperatorSessionUser }
  | { status: "failed" }
  | { status: "redirecting"; href: string };

const operatorNavigation: DashboardNavItem[] = [
  {
    label: "Overview",
    href: "/operator/dashboard",
    available: true,
    icon: ({ className }) => (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 8.25 20.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
      </svg>
    ),
  },
  {
    label: "Assigned Requests",
    href: "/operator/requests",
    available: true,
    icon: ({ className }) => (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12m-12 5.25h12m-12 5.25h12M3.75 6.75h.008v.008H3.75V6.75Zm0 5.25h.008v.008H3.75V12Zm0 5.25h.008v.008H3.75v-.008Z" />
      </svg>
    ),
  },
  {
    label: "Waste Sorting & Recycling",
    href: "/operator/recycling",
    available: true,
    icon: ({ className }) => (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5 17.1 2.25l-2.55 1.5m2.55-1.5 1.5 2.55M17.1 2.25H9.75a3 3 0 0 0-2.6 1.5L5.4 6.15m-1.65 3L.75 14.4l2.55 1.5m-2.55-1.5h6m-3-4.5 2.55 4.5m1.8 6.75h6a3 3 0 0 0 2.6-1.5l1.8-3.15m3.3-3.75 3 5.25-2.55 1.5m2.55-1.5h-6" />
      </svg>
    ),
  },
  {
    label: "Profile Settings",
    href: "/operator/profile",
    available: true,
    icon: ({ className }) => (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className}>
        <circle cx="12" cy="8" r="3.5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 20a7 7 0 0 1 14 0" />
      </svg>
    ),
  },];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseSessionUser(data: unknown): OperatorSessionUser | null {
  if (!isRecord(data) || !isRecord(data.user)) return null;
  const { id, name, email, role, image } = data.user;
  if (
    typeof id !== "string" || !id.trim() ||
    typeof name !== "string" || !name.trim() ||
    typeof email !== "string" || !email.trim() ||
    (role !== "customer" && role !== "operator" && role !== "admin")
  ) return null;
  return { id, name, email, image: typeof image === "string" && image.trim() ? image : null, role };
}

async function verifySession(): Promise<GuardState> {
  const token = getAuthToken();
  if (!token) {
    clearAuthToken();
    return { status: "redirecting", href: "/login" };
  }

  try {
    const session = await apiFetch<unknown>("/api/auth/get-session", { token });
    const user = parseSessionUser(session);
    if (!user) {
      clearAuthToken();
      return { status: "redirecting", href: "/login" };
    }
    if (user.role === "customer") return { status: "redirecting", href: "/dashboard" };
    if (user.role === "admin") return { status: "redirecting", href: "/admin/dashboard" };
    return { status: "ready", user };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      clearAuthToken();
      return { status: "redirecting", href: "/login" };
    }
    return { status: "failed" };
  }
}

function GuardPlaceholder({ message }: { message: string }) {
  return (
    <div role="status" aria-live="polite" className="grid min-h-dvh place-items-center px-4">
      <div className="grid w-full max-w-xs place-items-center gap-4 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <Skeleton className="size-12 rounded-full" />
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3 w-24" />
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}

export default function OperatorLayout({ children }: LayoutProps<"/operator">) {
  const router = useRouter();
  const [guard, setGuard] = useState<GuardState>({ status: "verifying" });
  const [attempt, setAttempt] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const logoutPendingRef = useRef(false);
  const verifyInFlightRef = useRef<Promise<GuardState> | null>(null);

  useEffect(() => {
    let cancelled = false;
    let pending = verifyInFlightRef.current;
    if (!pending) {
      pending = verifySession();
      verifyInFlightRef.current = pending;
    }
    void pending.then((next) => {
      verifyInFlightRef.current = null;
      if (!cancelled) setGuard(next);
    });
    return () => { cancelled = true; };
  }, [attempt]);

  useEffect(() => {
    if (guard.status === "redirecting") router.replace(guard.href);
  }, [guard, router]);

  function handleRetry() {
    setGuard({ status: "verifying" });
    setAttempt((value) => value + 1);
  }

  async function handleLogout() {
    if (logoutPendingRef.current) return;
    logoutPendingRef.current = true;
    setLogoutPending(true);
    try {
      await apiFetch("/api/auth/sign-out", {
        method: "POST",
        token: getAuthToken() ?? undefined,
        body: {},
        credentials: "include",
      });
      toast.success("Signed out", { description: "You have been signed out." });
    } catch {
      toast.error("Sign-out failed", { description: "We could not reach NUVYRA. Check your connection and try again." });
    } finally {
      logoutPendingRef.current = false;
      setLogoutPending(false);
      clearAuthToken();
      setGuard({ status: "redirecting", href: "/login" });
    }
  }

  if (guard.status === "ready") {
    return (
      <DashboardShell
        user={guard.user}
        role="operator"
        items={operatorNavigation}
        drawerOpen={drawerOpen}
        onDrawerOpenChange={setDrawerOpen}
        onLogout={handleLogout}
        logoutPending={logoutPending}
      >
        {children}
      </DashboardShell>
    );
  }

  if (guard.status === "failed") {
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <div role="alert" className="grid w-full max-w-sm gap-4 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
          <h1 className="text-base font-semibold">We couldn&apos;t verify your session</h1>
          <p className="text-sm text-muted-foreground">Check your connection and try again. Your saved sign-in was not removed.</p>
          <Button type="button" onClick={handleRetry} className="justify-self-center">Try again</Button>
        </div>
      </div>
    );
  }

  return <GuardPlaceholder message={guard.status === "redirecting" ? "Redirecting..." : "Checking your session..."} />;
}

