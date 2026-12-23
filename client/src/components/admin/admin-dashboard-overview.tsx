"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface CurrencyTotal { currency: string; amount: number; transactionCount: number }
interface MonthlyRevenue { month: number; byCurrency: Array<{ currency: string; amount: number }> }
interface CategoryWaste { categoryId: string; categoryName: string | null; collectedWeightKg: number; recyclableWeightKg: number; nonRecyclableWeightKg: number }
interface AdminDashboardData {
  year: number;
  totals: { customers: number; operators: number; requests: number; pendingRequests: number; scheduledPickups: number; completedRequests: number; collectedWasteKg: number; recycledWasteKg: number; recyclableWasteKg: number; nonRecyclableWasteKg: number };
  verifiedRevenue: { totalByCurrency: CurrencyTotal[]; monthly: MonthlyRevenue[] };
  monthlyCollectionRequests: Array<{ month: number; count: number }>;
  categoryWaste: CategoryWaste[];
  requestStatusDistribution: Array<{ status: string; count: number }>;
  limitations: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function isNumber(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value) && value >= 0; }
function isMonth(value: unknown): value is number { return Number.isInteger(value) && typeof value === "number" && value >= 1 && value <= 12; }
function hasEveryCalendarMonth(rows: Array<{ month: number }>): boolean {
  return rows.length === 12 && new Set(rows.map((row) => row.month)).size === 12 && Array.from({ length: 12 }, (_, index) => index + 1).every((month) => rows.some((row) => row.month === month));
}

function parseDashboardData(value: unknown): AdminDashboardData | null {
  if (!isRecord(value) || !Number.isInteger(value.year) || !isRecord(value.totals) || !isRecord(value.verifiedRevenue)) return null;
  const t = value.totals;
  const totalKeys = ["customers", "operators", "requests", "pendingRequests", "scheduledPickups", "completedRequests", "collectedWasteKg", "recycledWasteKg", "recyclableWasteKg", "nonRecyclableWasteKg"] as const;
  if (totalKeys.some((key) => !isNumber(t[key]))) return null;
  if (!Array.isArray(value.verifiedRevenue.totalByCurrency) || !Array.isArray(value.verifiedRevenue.monthly) || !Array.isArray(value.monthlyCollectionRequests) || !Array.isArray(value.categoryWaste) || !Array.isArray(value.requestStatusDistribution) || !Array.isArray(value.limitations)) return null;

  const totalByCurrency: CurrencyTotal[] = [];
  for (const row of value.verifiedRevenue.totalByCurrency) {
    if (!isRecord(row) || typeof row.currency !== "string" || !row.currency || !isNumber(row.amount) || !Number.isInteger(row.transactionCount) || typeof row.transactionCount !== "number" || row.transactionCount < 0) return null;
    totalByCurrency.push({ currency: row.currency, amount: row.amount, transactionCount: row.transactionCount });
  }
  const currencies = totalByCurrency.map((row) => row.currency);
  if (new Set(currencies).size !== currencies.length) return null;

  const monthly: MonthlyRevenue[] = [];
  for (const row of value.verifiedRevenue.monthly) {
    if (!isRecord(row) || !isMonth(row.month) || !Array.isArray(row.byCurrency)) return null;
    const byCurrency: MonthlyRevenue["byCurrency"] = [];
    for (const item of row.byCurrency) {
      if (!isRecord(item) || typeof item.currency !== "string" || !item.currency || !isNumber(item.amount)) return null;
      byCurrency.push({ currency: item.currency, amount: item.amount });
    }
    const monthlyCurrencies = byCurrency.map((item) => item.currency);
    if (new Set(monthlyCurrencies).size !== monthlyCurrencies.length || monthlyCurrencies.length !== currencies.length || currencies.some((currency) => !monthlyCurrencies.includes(currency))) return null;
    monthly.push({ month: row.month, byCurrency });
  }
  const monthlyCollectionRequests: AdminDashboardData["monthlyCollectionRequests"] = [];
  for (const row of value.monthlyCollectionRequests) {
    if (!isRecord(row) || !isMonth(row.month) || !Number.isInteger(row.count) || typeof row.count !== "number" || row.count < 0) return null;
    monthlyCollectionRequests.push({ month: row.month, count: row.count });
  }
  if (!hasEveryCalendarMonth(monthly) || !hasEveryCalendarMonth(monthlyCollectionRequests)) return null;
  const categoryWaste: CategoryWaste[] = [];
  for (const row of value.categoryWaste) {
    if (!isRecord(row) || typeof row.categoryId !== "string" || !(typeof row.categoryName === "string" || row.categoryName === null) || !isNumber(row.collectedWeightKg) || !isNumber(row.recyclableWeightKg) || !isNumber(row.nonRecyclableWeightKg)) return null;
    categoryWaste.push({ categoryId: row.categoryId, categoryName: row.categoryName, collectedWeightKg: row.collectedWeightKg, recyclableWeightKg: row.recyclableWeightKg, nonRecyclableWeightKg: row.nonRecyclableWeightKg });
  }
  const requestStatusDistribution: AdminDashboardData["requestStatusDistribution"] = [];
  for (const row of value.requestStatusDistribution) {
    if (!isRecord(row) || typeof row.status !== "string" || !Number.isInteger(row.count) || typeof row.count !== "number" || row.count < 0) return null;
    requestStatusDistribution.push({ status: row.status, count: row.count });
  }
  if (value.limitations.some((limitation) => typeof limitation !== "string")) return null;

  return {
    year: value.year as number,
    totals: Object.fromEntries(totalKeys.map((key) => [key, t[key]])) as AdminDashboardData["totals"],
    verifiedRevenue: { totalByCurrency, monthly },
    monthlyCollectionRequests,
    categoryWaste,
    requestStatusDistribution,
    limitations: value.limitations as string[],
  };
}

function parseEnvelope(value: unknown): AdminDashboardData | null {
  if (!isRecord(value) || value.success !== true) return null;
  return parseDashboardData(value.data);
}

function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value);
}

function formatCurrency(amount: number, currency: string): string {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount); }
  catch { return `${currency} ${formatNumber(amount, 2)}`; }
}

function ChartEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}

function BarRows({ rows, label, valueLabel, value, maxValue }: { rows: Array<{ key: string; label: string }>; label: string; valueLabel: (key: string) => string; value: (key: string) => number; maxValue: number }) {
  return <ul aria-label={label} className="grid gap-3">{rows.map((row) => {
    const amount = value(row.key);
    const width = maxValue > 0 ? Math.min(100, (amount / maxValue) * 100) : 0;
    return <li key={row.key} className="grid grid-cols-[minmax(4rem,auto)_1fr_auto] items-center gap-3 text-xs sm:text-sm"><span className="truncate text-muted-foreground">{row.label}</span><span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${width}%` }} /></span><span className="tabular-nums">{valueLabel(row.key)}</span></li>;
  })}</ul>;
}

function monthName(month: number) { return new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2020, month - 1, 1))); }

export function AdminDashboardOverview() {
  const router = useRouter();
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async (signal: AbortSignal) => {
    if (signal.aborted) return;
    const token = getAuthToken();
    if (!token) { clearAuthToken(); router.replace("/login"); return; }
    try {
      const result = parseEnvelope(await apiFetch<unknown>("/api/dashboard/admin", { token }));
      if (!result) throw new Error("The server returned an unexpected dashboard response.");
      if (!signal.aborted) setData(result);
    } catch (cause) {
      if (signal.aborted) return;
      if (cause instanceof ApiError && cause.status === 401) { clearAuthToken(); router.replace("/login"); return; }
      setError(cause instanceof Error ? cause.message : "Dashboard data could not be loaded.");
    } finally { if (!signal.aborted) setLoading(false); }
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));
    return () => controller.abort();
  }, [attempt, load]);

  function retry() { setData(null); setError(null); setLoading(true); setAttempt((value) => value + 1); }

  if (loading) return <section aria-label="Loading admin dashboard" className="grid gap-6"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 9 }, (_, index) => <Card key={index}><CardContent className="grid gap-3 pt-4"><Skeleton className="h-3 w-28" /><Skeleton className="h-7 w-20" /></CardContent></Card>)}</div><div className="grid gap-4 lg:grid-cols-2">{Array.from({ length: 4 }, (_, index) => <Card key={index}><CardContent className="grid gap-3 pt-4"><Skeleton className="h-5 w-40" /><Skeleton className="h-40 w-full" /></CardContent></Card>)}</div></section>;
  if (error || !data) return <div className="grid min-h-64 place-items-center"><div role="alert" className="grid max-w-md gap-3 rounded-xl border border-border bg-card p-6 text-center"><h2 className="font-semibold">Dashboard data is unavailable</h2><p className="text-sm text-muted-foreground">{error ?? "Try loading the dashboard again."}</p><Button type="button" onClick={retry} className="justify-self-center">Try again</Button></div></div>;

  const metrics: Array<{ title: string; value: number; unit?: string }> = [
    { title: "Total Customers", value: data.totals.customers },
    { title: "Total Operators", value: data.totals.operators },
    { title: "Total Requests", value: data.totals.requests },
    { title: "Pending / Requested", value: data.totals.pendingRequests },
    { title: "Scheduled Requests", value: data.totals.scheduledPickups },
    { title: "Completed Requests", value: data.totals.completedRequests },
    { title: "Total Waste Collected", value: data.totals.collectedWasteKg, unit: "kg" },
    { title: "Recyclable Waste", value: data.totals.recyclableWasteKg, unit: "kg" },
    { title: "Non-recyclable Waste", value: data.totals.nonRecyclableWasteKg, unit: "kg" },
  ];
  const maxRequests = Math.max(0, ...data.monthlyCollectionRequests.map((row) => row.count));
  const revenueCurrencies = data.verifiedRevenue.totalByCurrency;
  const monthlyMonths = [...data.verifiedRevenue.monthly].sort((a, b) => a.month - b.month);
  const categoryMax = Math.max(0, ...data.categoryWaste.map((row) => row.collectedWeightKg));
  const statusMax = Math.max(0, ...data.requestStatusDistribution.map((row) => row.count));
  const recyclingMax = Math.max(data.totals.recyclableWasteKg, data.totals.nonRecyclableWasteKg);

  return <section className="grid gap-6" aria-label="Admin dashboard overview">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{metrics.map((metric) => <Card key={metric.title} className="border-border/80"><CardHeader className="pb-0"><CardDescription>{metric.title}</CardDescription><CardTitle className="text-2xl tabular-nums">{formatNumber(metric.value, 2)}{metric.unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{metric.unit}</span>}</CardTitle></CardHeader></Card>)}</div>

    <Card><CardHeader><CardTitle>Verified Revenue</CardTitle><CardDescription>Successful paid transactions, shown separately by currency.</CardDescription></CardHeader><CardContent>{revenueCurrencies.length === 0 ? <ChartEmpty>No verified paid revenue is recorded.</ChartEmpty> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{revenueCurrencies.map((row) => <div key={row.currency} className="rounded-xl border border-border bg-muted/30 p-4"><p className="text-xs font-medium text-muted-foreground">{row.currency}</p><p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(row.amount, row.currency)}</p><p className="mt-1 text-xs text-muted-foreground">{formatNumber(row.transactionCount)} paid {row.transactionCount === 1 ? "transaction" : "transactions"}</p></div>)}</div>}</CardContent></Card>

    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Monthly Collection Requests</CardTitle><CardDescription>Requests created during {data.year}.</CardDescription></CardHeader><CardContent>{data.monthlyCollectionRequests.length === 0 || maxRequests === 0 ? <ChartEmpty>No monthly request activity is recorded for {data.year}.</ChartEmpty> : <div className="grid grid-cols-6 gap-x-2 gap-y-4 sm:grid-cols-12" role="group" aria-label={`Monthly collection requests created in ${data.year}`}>{[...data.monthlyCollectionRequests].sort((a, b) => a.month - b.month).map((row) => <div key={row.month} className="grid justify-items-center gap-2"><div aria-hidden="true" className="flex h-28 w-full items-end rounded-md bg-muted"><div className="w-full rounded-md bg-primary" style={{ height: `${Math.max(0, (row.count / maxRequests) * 100)}%` }} /></div><span className="text-[10px] text-muted-foreground">{monthName(row.month)}<span className="sr-only">: {row.count} requests</span></span></div>)}</div>}</CardContent></Card>

      <Card><CardHeader><CardTitle>Monthly Verified Revenue</CardTitle><CardDescription>Paid transactions by paid date in {data.year}; each currency has its own series.</CardDescription></CardHeader><CardContent className="grid gap-6">{revenueCurrencies.length === 0 ? <ChartEmpty>No monthly verified revenue is recorded.</ChartEmpty> : revenueCurrencies.map(({ currency }) => {
        const values = monthlyMonths.map((row) => row.byCurrency.find((item) => item.currency === currency)?.amount ?? 0);
        const maximum = Math.max(0, ...values);
        return <div key={currency} className="grid gap-3"><h3 className="text-sm font-medium">{currency}</h3>{maximum === 0 ? <p className="text-sm text-muted-foreground">No {currency} revenue recorded during {data.year}.</p> : <div className="grid grid-cols-6 gap-x-2 gap-y-4 sm:grid-cols-12" role="group" aria-label={`Monthly verified revenue paid in ${currency} during ${data.year}`}>{monthlyMonths.map((row) => { const amount = row.byCurrency.find((item) => item.currency === currency)?.amount ?? 0; return <div key={row.month} className="grid justify-items-center gap-2"><div aria-hidden="true" className="flex h-24 w-full items-end rounded-md bg-muted"><div className="w-full rounded-md bg-deep-pine dark:bg-acid-lime" style={{ height: `${maximum > 0 ? (amount / maximum) * 100 : 0}%` }} /></div><span className="text-[10px] text-muted-foreground">{monthName(row.month)}<span className="sr-only">: {formatCurrency(amount, currency)}</span></span></div>; })}</div>}</div>;
      })}</CardContent></Card>

      <Card><CardHeader><CardTitle>Category Waste Distribution</CardTitle><CardDescription>Actual collected weight by category, for requests with persisted collection dates.</CardDescription></CardHeader><CardContent>{data.categoryWaste.length === 0 || categoryMax === 0 ? <ChartEmpty>No actual collected category weights are available.</ChartEmpty> : <BarRows label="Category distribution by actual collected weight in kilograms" rows={data.categoryWaste.map((row) => ({ key: row.categoryId, label: row.categoryName ?? "Category name unavailable" }))} value={(key) => data.categoryWaste.find((row) => row.categoryId === key)?.collectedWeightKg ?? 0} valueLabel={(key) => `${formatNumber(data.categoryWaste.find((row) => row.categoryId === key)?.collectedWeightKg ?? 0, 2)} kg`} maxValue={categoryMax} />}</CardContent></Card>

      <Card><CardHeader><CardTitle>Recyclable vs Non-recyclable Waste</CardTitle><CardDescription>Persisted weights from processed recycling records.</CardDescription></CardHeader><CardContent>{recyclingMax === 0 ? <ChartEmpty>No processed recycling weights are recorded.</ChartEmpty> : <BarRows label="Recyclable and non-recyclable waste weights in kilograms" rows={[{ key: "recyclable", label: "Recyclable" }, { key: "non-recyclable", label: "Non-recyclable" }]} value={(key) => key === "recyclable" ? data.totals.recyclableWasteKg : data.totals.nonRecyclableWasteKg} valueLabel={(key) => `${formatNumber(key === "recyclable" ? data.totals.recyclableWasteKg : data.totals.nonRecyclableWasteKg, 2)} kg`} maxValue={recyclingMax} />}</CardContent></Card>

      <Card className="lg:col-span-2"><CardHeader><CardTitle>Request Status Distribution</CardTitle><CardDescription>Current persisted request counts by status.</CardDescription></CardHeader><CardContent>{data.requestStatusDistribution.length === 0 || statusMax === 0 ? <ChartEmpty>No request status counts are available.</ChartEmpty> : <BarRows label="Request status distribution" rows={data.requestStatusDistribution.map((row) => ({ key: row.status, label: row.status.replaceAll("_", " ") }))} value={(key) => data.requestStatusDistribution.find((row) => row.status === key)?.count ?? 0} valueLabel={(key) => formatNumber(data.requestStatusDistribution.find((row) => row.status === key)?.count ?? 0)} maxValue={statusMax} />}</CardContent></Card>
    </div>

    {data.limitations.length > 0 && <Card><CardHeader><CardTitle>Aggregation limitations</CardTitle><CardDescription>Notes returned with the dashboard data.</CardDescription></CardHeader><CardContent><ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{data.limitations.map((limitation, index) => <li key={`${limitation}-${index}`}>{limitation}</li>)}</ul></CardContent></Card>}
  </section>;
}
