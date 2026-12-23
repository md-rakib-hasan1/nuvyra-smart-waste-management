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

interface PaymentTransactionDetails {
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

const dateFormatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});
const numberFormatter = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseDetails(value: unknown): PaymentTransactionDetails | null {
  if (!isRecord(value) || !isRecord(value.data)) return null;
  const data = value.data;
  if (
    typeof data.id !== "string" ||
    typeof data.requestId !== "string" ||
    typeof data.requestNumber !== "string" ||
    typeof data.amount !== "number" ||
    !Number.isFinite(data.amount) ||
    typeof data.currency !== "string" ||
    typeof data.status !== "string" ||
    (data.paymentMethod !== null && typeof data.paymentMethod !== "string") ||
    typeof data.paymentGateway !== "string" ||
    (data.paidAt !== null && typeof data.paidAt !== "string") ||
    typeof data.createdAt !== "string"
  ) return null;
  return {
    id: data.id,
    requestId: data.requestId,
    requestNumber: data.requestNumber,
    amount: data.amount,
    currency: data.currency,
    status: data.status,
    paymentMethod: data.paymentMethod,
    paymentGateway: data.paymentGateway,
    paidAt: data.paidAt,
    createdAt: data.createdAt,
  };
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : dateFormatter.format(date);
}

function formatStatus(status: string): string {
  return status.split("_").map((word) => word.charAt(0) + word.slice(1).toLowerCase()).join(" ");
}

function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency: currency.toUpperCase() }).format(amount);
  } catch {
    return `${numberFormatter.format(amount)} ${currency.toUpperCase()}`;
  }
}

export function CustomerPaymentDetails({ transactionId }: { transactionId: string }) {
  const router = useRouter();
  const [transaction, setTransaction] = useState<PaymentTransactionDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    const token = getAuthToken();
    if (!token) {
      clearAuthToken();
      router.replace("/login");
      return;
    }
    try {
      const response = await apiFetch<unknown>(
        `/api/payments/transactions/${encodeURIComponent(transactionId)}`,
        { token },
      );
      const parsed = parseDetails(response);
      if (!parsed) throw new Error("We received an unexpected transaction response.");
      setTransaction(parsed);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      if (cause instanceof ApiError && cause.status === 404) {
        setNotFound(true);
        return;
      }
      const message = cause instanceof Error ? cause.message : "Could not load this transaction.";
      setError(message);
      toast.error("Payment details unavailable", { description: message });
    } finally {
      setLoading(false);
    }
  }, [router, transactionId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void loadDetails(); });
    return () => cancelAnimationFrame(frame);
  }, [loadDetails]);

  if (loading) {
    return <div role="status" aria-live="polite" className="grid gap-4"><span className="sr-only">Loading payment details...</span><Skeleton className="h-9 w-56" /><Skeleton className="h-72 w-full rounded-xl" /></div>;
  }
  if (notFound) {
    return <section role="status" className="mx-auto grid max-w-xl justify-items-center gap-4 rounded-xl border bg-card p-8 text-center"><div><h2 className="font-semibold">Payment transaction not found</h2><p className="mt-2 text-sm text-muted-foreground">This transaction may not exist or may not belong to your account.</p></div><Button asChild variant="outline"><Link href="/dashboard/payments">Back to payment history</Link></Button></section>;
  }
  if (error || !transaction) {
    return <section role="alert" className="mx-auto grid max-w-xl justify-items-center gap-4 rounded-xl border bg-card p-8 text-center"><div><h2 className="font-semibold">We could not load this payment</h2><p className="mt-2 text-sm text-muted-foreground">{error ?? "Please try again."}</p></div><Button variant="outline" onClick={() => void loadDetails()}>Try again</Button></section>;
  }

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-5">
      <Button asChild variant="outline" className="w-fit"><Link href="/dashboard/payments">Back to payment history</Link></Button>
      <Card className="overflow-hidden border-primary/15 shadow-sm">
        <div aria-hidden="true" className="h-1.5 bg-gradient-to-r from-primary via-deep-pine to-acid-lime dark:via-emerald" />
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div><CardDescription>Payment transaction</CardDescription><CardTitle className="mt-1 font-mono text-base break-all sm:text-lg">{transaction.id}</CardTitle></div>
          <Badge variant={transaction.status === "PAID" ? "default" : transaction.status === "FAILED" ? "destructive" : "outline"}>{formatStatus(transaction.status)}</Badge>
        </CardHeader>
        <CardContent className="grid gap-6">
          <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatAmount(transaction.amount, transaction.currency)}</p>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <div><dt className="text-xs font-medium text-muted-foreground">Request number</dt><dd className="mt-1 font-mono text-sm">{transaction.requestNumber}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Linked request</dt><dd className="mt-1 text-sm"><Link className="underline-offset-4 hover:underline" href={`/dashboard/requests/${encodeURIComponent(transaction.requestId)}`}>View collection request</Link></dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Payment gateway</dt><dd className="mt-1 text-sm">{transaction.paymentGateway}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Payment method</dt><dd className="mt-1 text-sm">{transaction.paymentMethod ?? "Not available"}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">{transaction.paidAt ? "Payment date" : "Initiated"}</dt><dd className="mt-1 text-sm">{formatDate(transaction.paidAt ?? transaction.createdAt)}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Transaction created</dt><dd className="mt-1 text-sm">{formatDate(transaction.createdAt)}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Status</dt><dd className="mt-1 text-sm">{formatStatus(transaction.status)}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Currency</dt><dd className="mt-1 text-sm">{transaction.currency.toUpperCase()}</dd></div>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
