"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

interface PaidCurrencyTotal {
  currency: string;
  amount: number;
  transactionCount: number;
}

interface RecentRequest {
  id: string;
  requestNumber: string;
  createdAt: string;
  status: string;
  paymentStatus: string;
  estimatedCollectionFee: number;
}

interface DashboardData {
  totals: {
    totalRequests: number;
    pendingRequests: number;
    scheduledPickups: number;
    completedCollections: number;
    totalWasteCollectedKg: number;
  };
  totalAmountPaidByCurrency: PaidCurrencyTotal[];
  requestStatusOverview: Array<{ status: string; count: number }>;
  recentRequests: RecentRequest[];
}

const dateFormatter = new Intl.DateTimeFormat("en", {
  year: "numeric",
  month: "short",
  day: "numeric",
});
const numberFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 2,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function parseDashboardData(value: unknown): DashboardData | null {
  if (!isRecord(value) || !isRecord(value.data)) return null;
  const data = value.data;
  const totals = data.totals;
  if (
    !isRecord(totals) ||
    !isInteger(totals.totalRequests) ||
    !isInteger(totals.pendingRequests) ||
    !isInteger(totals.scheduledPickups) ||
    !isInteger(totals.completedCollections) ||
    typeof totals.totalWasteCollectedKg !== "number" ||
    !Number.isFinite(totals.totalWasteCollectedKg) ||
    !Array.isArray(data.totalAmountPaidByCurrency) ||
    !Array.isArray(data.requestStatusOverview) ||
    !Array.isArray(data.recentRequests)
  ) {
    return null;
  }

  const totalAmountPaidByCurrency: PaidCurrencyTotal[] = [];
  for (const entry of data.totalAmountPaidByCurrency) {
    if (
      !isRecord(entry) ||
      typeof entry.currency !== "string" ||
      typeof entry.amount !== "number" ||
      !Number.isFinite(entry.amount) ||
      !isInteger(entry.transactionCount)
    ) return null;
    totalAmountPaidByCurrency.push({
      currency: entry.currency,
      amount: entry.amount,
      transactionCount: entry.transactionCount,
    });
  }

  const requestStatusOverview: DashboardData["requestStatusOverview"] = [];
  for (const entry of data.requestStatusOverview) {
    if (!isRecord(entry) || typeof entry.status !== "string" || !isInteger(entry.count)) {
      return null;
    }
    requestStatusOverview.push({ status: entry.status, count: entry.count });
  }

  const recentRequests: RecentRequest[] = [];
  for (const entry of data.recentRequests) {
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      typeof entry.requestNumber !== "string" ||
      typeof entry.createdAt !== "string" ||
      typeof entry.status !== "string" ||
      typeof entry.paymentStatus !== "string" ||
      typeof entry.estimatedCollectionFee !== "number" ||
      !Number.isFinite(entry.estimatedCollectionFee)
    ) return null;
    recentRequests.push({
      id: entry.id,
      requestNumber: entry.requestNumber,
      createdAt: entry.createdAt,
      status: entry.status,
      paymentStatus: entry.paymentStatus,
      estimatedCollectionFee: entry.estimatedCollectionFee,
    });
  }

  return {
    totals: {
      totalRequests: totals.totalRequests as number,
      pendingRequests: totals.pendingRequests as number,
      scheduledPickups: totals.scheduledPickups as number,
      completedCollections: totals.completedCollections as number,
      totalWasteCollectedKg: totals.totalWasteCollectedKg,
    },
    totalAmountPaidByCurrency,
    requestStatusOverview,
    recentRequests,
  };
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : dateFormatter.format(date);
}

function formatStatus(status: string): string {
  return status
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");
}

function formatCurrency(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(amount);
  } catch {
    return `${numberFormatter.format(amount)} ${currency.toUpperCase()}`;
  }
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-5">
      <span className="sr-only">Loading your dashboard...</span>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-32 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(17rem,1fr)]">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}

const statusVariant = (status: string) => {
  if (status === "REJECTED") return "destructive" as const;
  if (status === "REQUESTED" || status === "AWAITING_PAYMENT") return "secondary" as const;
  if (status === "COMPLETED" || status === "PAID") return "default" as const;
  return "outline" as const;
};

export function CustomerDashboardOverview() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }

    try {
      const response = await apiFetch<unknown>("/api/dashboard/customer", { token });
      const parsed = parseDashboardData(response);
      if (!parsed) throw new Error("We received an unexpected dashboard response.");
      setData(parsed);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      const message = cause instanceof Error
        ? cause.message
        : "We could not load your dashboard.";
      setError(message);
      toast.error("Dashboard unavailable", { description: message });
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void loadDashboard(); });
    return () => cancelAnimationFrame(frame);
  }, [loadDashboard]);

  if (loading) return <DashboardSkeleton />;
  if (error || !data) {
    return (
      <section role="alert" className="mx-auto grid max-w-xl justify-items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="grid gap-2">
          <h2 className="text-lg font-semibold">Your dashboard could not load</h2>
          <p className="text-sm text-muted-foreground">{error ?? "Please try again."}</p>
        </div>
        <Button type="button" variant="outline" onClick={() => void loadDashboard()}>Try again</Button>
      </section>
    );
  }

  const { totals } = data;
  const statItems = [
    { label: "Total Requests", value: numberFormatter.format(totals.totalRequests), note: "All your requests" },
    { label: "Pending Requests", value: numberFormatter.format(totals.pendingRequests), note: "Awaiting review" },
    { label: "Scheduled Pickups", value: numberFormatter.format(totals.scheduledPickups), note: "Pickup scheduled" },
    { label: "Completed Collections", value: numberFormatter.format(totals.completedCollections), note: "Collection completed" },
    { label: "Total Waste Collected", value: `${numberFormatter.format(totals.totalWasteCollectedKg)} kg`, note: "Recorded actual weight" },
  ];
  const maxStatusCount = Math.max(0, ...data.requestStatusOverview.map(({ count }) => count));

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6">
      <header className="relative overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-secondary/40 px-5 py-6 shadow-sm sm:px-7 sm:py-8">
        <div aria-hidden="true" className="absolute -top-16 -right-12 size-48 rounded-full border border-primary/10" />
        <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">Customer dashboard</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Your collection overview</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Track your requests, completed collections, and payments in one place.</p>
      </header>

      {totals.totalRequests === 0 && (
        <Card className="border-primary/20 bg-primary/[0.03]">
          <CardContent className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-semibold">Start your first collection request</h3>
              <p className="mt-1 text-sm text-muted-foreground">Your request activity will appear here as it is recorded.</p>
            </div>
            <Button asChild><Link href="/dashboard/requests/new">Request a pickup</Link></Button>
          </CardContent>
        </Card>
      )}

      <section aria-label="Collection statistics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {statItems.map((item, index) => (
          <Card key={item.label} className="relative min-h-32 border-border/80 shadow-sm">
            <div aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${index % 2 === 0 ? "bg-primary" : "bg-deep-pine dark:bg-acid-lime"}`} />
            <CardHeader className="pb-0">
              <CardDescription>{item.label}</CardDescription>
              <CardTitle className="text-2xl tracking-tight sm:text-3xl">{item.value}</CardTitle>
            </CardHeader>
            <CardContent><p className="text-xs text-muted-foreground">{item.note}</p></CardContent>
          </Card>
        ))}
        <Card className="relative min-h-32 border-border/80 shadow-sm">
          <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-deep-pine dark:bg-acid-lime" />
          <CardHeader className="pb-0"><CardDescription>Total Amount Paid</CardDescription></CardHeader>
          <CardContent className="grid gap-1.5">
            {data.totalAmountPaidByCurrency.length > 0 ? data.totalAmountPaidByCurrency.map((entry) => (
              <p key={entry.currency} className="text-xl font-semibold tracking-tight sm:text-2xl">
                <span className="sr-only">{entry.currency}: </span>{formatCurrency(entry.amount, entry.currency)}
              </p>
            )) : <p className="text-xl font-semibold tracking-tight sm:text-2xl">No payments yet</p>}
            <p className="text-xs text-muted-foreground">Successful payments only, grouped by currency</p>
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(18rem,1fr)]">
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div><CardTitle>Recent Collection Requests</CardTitle><CardDescription className="mt-1">Your five most recently submitted requests</CardDescription></div>
            <Button asChild variant="outline" size="sm"><Link href="/dashboard/requests">View all</Link></Button>
          </CardHeader>
          <CardContent>
            {data.recentRequests.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No collection requests yet.</p>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[38rem] text-left text-sm">
                    <thead><tr className="border-b text-xs text-muted-foreground"><th scope="col" className="pb-3 font-medium">Request</th><th scope="col" className="pb-3 font-medium">Date</th><th scope="col" className="pb-3 font-medium">Status</th><th scope="col" className="pb-3 font-medium">Payment</th><th scope="col" className="pb-3 text-right font-medium">Est. fee</th></tr></thead>
                    <tbody>{data.recentRequests.map((request) => <tr key={request.id} className="border-b last:border-0"><td className="py-3 font-mono text-xs"><Link className="underline-offset-4 hover:underline" href={`/dashboard/requests/${request.id}`}>{request.requestNumber}</Link></td><td className="py-3 text-muted-foreground">{formatDate(request.createdAt)}</td><td className="py-3"><Badge variant={statusVariant(request.status)}>{formatStatus(request.status)}</Badge></td><td className="py-3"><Badge variant={request.paymentStatus === "PAID" ? "default" : "outline"}>{formatStatus(request.paymentStatus)}</Badge></td><td className="py-3 text-right tabular-nums">{numberFormatter.format(request.estimatedCollectionFee)}</td></tr>)}</tbody>
                  </table>
                </div>
                <ul className="grid gap-3 md:hidden">
                  {data.recentRequests.map((request) => (
                    <li key={request.id} className="rounded-lg border border-border p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2"><Link className="font-mono text-xs font-semibold underline-offset-4 hover:underline" href={`/dashboard/requests/${request.id}`}>{request.requestNumber}</Link><Badge variant={statusVariant(request.status)}>{formatStatus(request.status)}</Badge></div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><p className="text-muted-foreground">{formatDate(request.createdAt)}</p><p className="text-right font-medium">Fee {numberFormatter.format(request.estimatedCollectionFee)}</p><p className="col-span-2">Payment: {formatStatus(request.paymentStatus)}</p></div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Request Status Overview</CardTitle><CardDescription>Current status of your requests</CardDescription></CardHeader>
          <CardContent>
            {data.requestStatusOverview.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No request statuses to show.</p>
            ) : (
              <ul className="grid gap-4">
                {data.requestStatusOverview.map(({ status, count }) => {
                  const percent = maxStatusCount === 0 ? 0 : Math.round((count / maxStatusCount) * 100);
                  return <li key={status}>
                    <div className="mb-1.5 flex items-center justify-between gap-3"><span className="text-sm font-medium">{formatStatus(status)}</span><span className="text-sm tabular-nums text-muted-foreground">{count}</span></div>
                    <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} /></div>
                  </li>;
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
