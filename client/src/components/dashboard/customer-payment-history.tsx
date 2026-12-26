"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import { formatCurrency } from "@/lib/format-currency";

interface PaymentTransaction {
  id: string;
  requestId: string;
  requestNumber: string;
  amount: number;
  currency: string;
  status: string;
  paymentMethod: string | null;
  paymentGateway: string;
  paidAt: string | null;
  createdAt: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const PAGE_SIZE = 20;
const dateFormatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseTransaction(value: unknown): PaymentTransaction | null {
  if (!isRecord(value)) return null;
  const {
    id,
    requestId,
    requestNumber,
    amount,
    currency,
    status,
    paymentMethod,
    paymentGateway,
    paidAt,
    createdAt,
  } = value;
  if (
    typeof id !== "string" ||
    typeof requestId !== "string" ||
    typeof requestNumber !== "string" ||
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    typeof currency !== "string" ||
    typeof status !== "string" ||
    (paymentMethod !== null && typeof paymentMethod !== "string") ||
    typeof paymentGateway !== "string" ||
    (paidAt !== null && typeof paidAt !== "string") ||
    typeof createdAt !== "string"
  ) return null;
  return {
    id,
    requestId,
    requestNumber,
    amount,
    currency,
    status,
    paymentMethod,
    paymentGateway,
    paidAt,
    createdAt,
  };
}

function parseHistory(value: unknown): { transactions: PaymentTransaction[]; pagination: Pagination } | null {
  if (!isRecord(value) || !Array.isArray(value.data) || !isRecord(value.pagination)) return null;
  const { page, limit, total, totalPages } = value.pagination;
  if (![page, limit, total, totalPages].every((item) => typeof item === "number" && Number.isInteger(item))) return null;
  const transactions: PaymentTransaction[] = [];
  for (const item of value.data) {
    const parsed = parseTransaction(item);
    if (!parsed) return null;
    transactions.push(parsed);
  }
  return {
    transactions,
    pagination: { page: page as number, limit: limit as number, total: total as number, totalPages: totalPages as number },
  };
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : dateFormatter.format(date);
}

function formatStatus(status: string): string {
  return status.split("_").map((word) => word.charAt(0) + word.slice(1).toLowerCase()).join(" ");
}

function statusVariant(status: string) {
  if (status === "PAID") return "default" as const;
  if (status === "FAILED") return "destructive" as const;
  if (status === "PENDING" || status === "CREATING") return "secondary" as const;
  return "outline" as const;
}

function formatAmount(amount: number, currency: string): string {
  return formatCurrency(amount, currency);
}

function HistorySkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4">
      <span className="sr-only">Loading payment history...</span>
      <Skeleton className="h-24 rounded-xl" />
      <div className="hidden rounded-xl border p-4 lg:grid lg:gap-4">
        {[0, 1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-9 w-full" />)}
      </div>
      <div className="grid gap-3 lg:hidden">
        {[0, 1, 2].map((row) => <Skeleton key={row} className="h-36 rounded-xl" />)}
      </div>
    </div>
  );
}

export function CustomerPaymentHistory() {
  const router = useRouter();
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }
    let pageCorrectionPending = false;
    try {
      const result = await apiFetch<unknown>(
        `/api/payments/history?page=${page}&limit=${PAGE_SIZE}`,
        { token },
      );
      const parsed = parseHistory(result);
      if (!parsed) throw new Error("We received an unexpected payment history response.");
      if (parsed.pagination.total > 0 && parsed.pagination.totalPages < 1) {
        throw new Error("We received invalid payment pagination metadata.");
      }
      if (
        parsed.transactions.length === 0 &&
        parsed.pagination.total > 0 &&
        page > parsed.pagination.totalPages
      ) {
        pageCorrectionPending = true;
        setPage(Math.max(1, parsed.pagination.totalPages));
        return;
      }
      setTransactions(parsed.transactions);
      setPagination(parsed.pagination);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      const message = cause instanceof Error ? cause.message : "Could not load payment history.";
      setError(message);
      toast.error("Payment history unavailable", { description: message });
    } finally {
      if (!pageCorrectionPending) setLoading(false);
    }
  }, [page, router]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void loadHistory(); });
    return () => cancelAnimationFrame(frame);
  }, [loadHistory]);

  if (loading) return <HistorySkeleton />;
  if (error || !pagination) {
    return <section role="alert" className="mx-auto grid max-w-xl justify-items-center gap-4 rounded-xl border bg-card p-8 text-center"><h2 className="font-semibold">We could not load your payment history</h2><p className="text-sm text-muted-foreground">{error ?? "Please try again."}</p><Button variant="outline" onClick={() => void loadHistory()}>Try again</Button></section>;
  }

  const start = pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1;
  const end = Math.min(page * pagination.limit, pagination.total);
  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6">
      <header className="rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-secondary/35 px-5 py-6 shadow-sm sm:px-7 sm:py-8">
        <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">Customer account</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Payment History</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Review payment attempts recorded for your collection requests.</p>
      </header>

      <Card>
        <CardHeader><CardTitle>Transactions</CardTitle><CardDescription>Payment gateway and payment method are shown separately.</CardDescription></CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-border px-5 py-10 text-center">
              <h3 className="font-semibold">No payment transactions yet</h3>
              <p className="max-w-md text-sm text-muted-foreground">Payment records will appear here when a payment attempt is recorded for one of your requests.</p>
              <Button asChild variant="outline"><Link href="/dashboard/requests">View my requests</Link></Button>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[72rem] table-fixed text-left text-sm">
                  <thead><tr className="border-b text-xs text-muted-foreground"><th scope="col" className="w-48 border-r border-border px-4 pb-3 font-medium">Request</th><th scope="col" className="w-60 px-4 pb-3 font-medium">Transaction ID</th><th scope="col" className="w-32 px-3 pb-3 font-medium">Amount</th><th scope="col" className="w-40 px-3 pb-3 font-medium">Gateway / method</th><th scope="col" className="w-44 px-3 pb-3 font-medium">Payment date</th><th scope="col" className="w-28 px-3 pb-3 font-medium">Status</th><th scope="col" className="w-36 px-3 pb-3 text-right font-medium">Details</th></tr></thead>
                  <tbody>{transactions.map((transaction) => <tr key={transaction.id} className="border-b last:border-0"><td className="break-words border-r border-border px-4 py-3 font-mono text-xs leading-5" title={transaction.requestNumber}>{transaction.requestNumber}</td><td className="break-all px-4 py-3 font-mono text-xs leading-5 text-muted-foreground" title={transaction.id}>{transaction.id}</td><td className="px-3 py-3 whitespace-nowrap tabular-nums">{formatAmount(transaction.amount, transaction.currency)}</td><td className="px-3 py-3"><span>{transaction.paymentGateway}</span><span className="block text-xs text-muted-foreground">Method: {transaction.paymentMethod ?? "Not available"}</span></td><td className="px-3 py-3 whitespace-nowrap"><span className="block text-xs text-muted-foreground">{transaction.paidAt ? "Paid" : "Initiated"}</span>{formatDate(transaction.paidAt ?? transaction.createdAt)}</td><td className="px-3 py-3 whitespace-nowrap"><Badge variant={statusVariant(transaction.status)}>{formatStatus(transaction.status)}</Badge></td><td className="px-3 py-3 whitespace-nowrap text-right"><Button asChild variant="outline" size="sm"><Link href={`/dashboard/payments/${encodeURIComponent(transaction.id)}`}>View Details</Link></Button></td></tr>)}</tbody>
                </table>
              </div>
              <ul className="grid gap-3 lg:hidden">
                {transactions.map((transaction) => (
                  <li key={transaction.id} className="rounded-xl border border-border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2"><span className="font-mono text-xs font-semibold">{transaction.requestNumber}</span><Badge variant={statusVariant(transaction.status)}>{formatStatus(transaction.status)}</Badge></div>
                    <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">{transaction.id}</p>
                    <p className="mt-3 text-lg font-semibold tabular-nums">{formatAmount(transaction.amount, transaction.currency)}</p>
                    <dl className="mt-3 grid grid-cols-2 gap-3 text-xs"><div><dt className="text-muted-foreground">Gateway</dt><dd className="mt-1">{transaction.paymentGateway}</dd></div><div><dt className="text-muted-foreground">Payment method</dt><dd className="mt-1">{transaction.paymentMethod ?? "Not available"}</dd></div><div className="col-span-2"><dt className="text-muted-foreground">{transaction.paidAt ? "Paid" : "Initiated"}</dt><dd className="mt-1">{formatDate(transaction.paidAt ?? transaction.createdAt)}</dd></div></dl>
                    <Button asChild variant="outline" size="sm" className="mt-4 w-full"><Link href={`/dashboard/payments/${encodeURIComponent(transaction.id)}`}>View Details</Link></Button>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">Showing {start}-{end} of {pagination.total} {pagination.total === 1 ? "transaction" : "transactions"}</p>
                <div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button><span className="text-sm text-muted-foreground">Page {page} of {Math.max(1, pagination.totalPages)}</span><Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button></div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
