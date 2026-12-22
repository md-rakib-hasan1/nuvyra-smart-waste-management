"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import type { AuthRole } from "@/components/layout/navbar";

interface DashboardSessionUser {
  id: string;
  name: string;
  email: string;
  role: AuthRole;
}

const dashboardDestinations: Record<AuthRole, string> = {
  customer: "/dashboard",
  operator: "/operator/dashboard",
  admin: "/admin/dashboard",
};

type GuardState =
  | { status: "verifying" }
  | { status: "ready"; user: DashboardSessionUser }
  | { status: "failed" }
  | { status: "redirecting"; href: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Strictly validates `GET /api/auth/get-session` data (`null` or
 * `{ session, user }`): non-empty string `id`/`name`/`email` and a known role.
 */
function parseSessionUser(data: unknown): DashboardSessionUser | null {
  if (!isRecord(data) || !isRecord(data.user)) {
    return null;
  }

  const { id, name, email, role } = data.user;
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

  return { id, name, email, role };
}

/**
 * Resolves the guard outcome for the current token. Never throws: network and
 * server failures map to `{ status: "failed" }` so the token stays in place.
 */
async function verifySession(): Promise<GuardState> {
  try {
    const token = getAuthToken();
    if (!token) {
      return { status: "redirecting", href: "/login" };
    }

    const data = await apiFetch("/api/auth/get-session", { token });
    const user = parseSessionUser(data);
    if (!user) {
      // Authoritative null/invalid session: drop the stale token.
      clearAuthToken();
      return { status: "redirecting", href: "/login" };
    }

    if (user.role !== "customer") {
      return { status: "redirecting", href: dashboardDestinations[user.role] };
    }

    return { status: "ready", user };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      clearAuthToken();
      return { status: "redirecting", href: "/login" };
    }

    // Network or server failure: keep the token and offer a retry.
    return { status: "failed" };
  }
}

function GuardPlaceholder({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid min-h-dvh place-items-center px-4"
    >
      <div className="grid w-full max-w-xs place-items-center gap-4 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <Skeleton className="size-12 rounded-full" />
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3 w-24" />
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  const router = useRouter();
  const [guard, setGuard] = useState<GuardState>({ status: "verifying" });
  const [attempt, setAttempt] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const logoutPendingRef = useRef(false);
  const verifyInFlightRef = useRef<Promise<GuardState> | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      // Reuse an in-flight verification so Strict Mode's second effect run
      // (and any duplicate trigger) awaits the same single request.
      let pending = verifyInFlightRef.current;
      if (!pending) {
        pending = verifySession();
        verifyInFlightRef.current = pending;
      }

      const next = await pending;
      verifyInFlightRef.current = null;
      if (cancelled) {
        return;
      }
      setGuard(next);
    }

    void run();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    if (guard.status === "redirecting") {
      router.replace(guard.href);
    }
  }, [guard, router]);

  function handleRetry() {
    setGuard({ status: "verifying" });
    setAttempt((value) => value + 1);
  }

  async function handleLogout() {
    if (logoutPendingRef.current) {
      return;
    }

    logoutPendingRef.current = true;
    setLogoutPending(true);

    try {
      await apiFetch("/api/auth/sign-out", {
        method: "POST",
        token: getAuthToken() ?? undefined,
        body: {},
        credentials: "include",
      });
      toast.success("Signed out", {
        description: "You have been signed out.",
      });
    } catch {
      toast.error("Sign-out failed", {
        description:
          "We could not reach NUVYRA. Check your connection and try again.",
      });
    } finally {
      logoutPendingRef.current = false;
      setLogoutPending(false);
      // Always clear local auth and dashboard session state.
      clearAuthToken();
      setGuard({ status: "redirecting", href: "/login" });
    }
  }

  if (guard.status === "ready") {
    const { user } = guard;

    return (
      <div className="flex min-h-dvh w-full overflow-x-clip">
        <Sidebar
          user={user}
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          onLogout={handleLogout}
          logoutPending={logoutPending}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            user={user}
            menuOpen={drawerOpen}
            role="customer"
            onOpenMenu={() => setDrawerOpen(true)}
            onLogout={handleLogout}
            logoutPending={logoutPending}
          />
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>
      </div>
    );
  }

  if (guard.status === "failed") {
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <div
          role="alert"
          className="grid w-full max-w-sm gap-4 rounded-xl border border-border bg-card p-8 text-center shadow-sm"
        >
          <span
            aria-hidden="true"
            className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive"
          >
            <svg
              aria-hidden="true"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.8}
              stroke="currentColor"
              className="size-6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
              />
            </svg>
          </span>
          <div className="grid gap-1.5">
            <h1 className="text-base font-semibold text-foreground">
              We couldn&apos;t verify your session
            </h1>
            <p className="text-sm text-muted-foreground">
              Check your connection and try again. Your saved sign-in was not
              removed.
            </p>
          </div>
          <Button
            type="button"
            onClick={handleRetry}
            className="justify-self-center"
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <GuardPlaceholder
      message={
        guard.status === "redirecting"
          ? "Redirecting…"
          : "Checking your session…"
      }
    />
  );
}
