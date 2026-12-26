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
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import { formatCurrency } from "@/lib/format-currency";
type PaymentStatusResponse = {
  success: boolean;
  data: {
    request: {
      id: string;
      requestNumber: string;
      status: string;
      paymentStatus: string;
      finalCollectionFee: number | null;
    };
    transactions: Array<{
      id: string;
      status: string;
      amountMinor: number;
      currency: string;
      createdAt: string;
    }>;
  };
};
type ResultStatus = "loading" | "paid" | "pending" | "cancelled" | "error";
type Props = {
  requestId: string | null;
  cancelled: boolean;
};
export function CustomerPaymentResult({ requestId, cancelled }: Props) {
  const router = useRouter();
  const [status, setStatus] = useState<ResultStatus>(
    cancelled ? "cancelled" : "loading"
  );
  const [requestNumber, setRequestNumber] = useState("");
  const [paymentAmount, setPaymentAmount] = useState<{ amountMinor: number; currency: string } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [retryKey, setRetryKey] = useState(0);
  const checkPayment = useCallback(async () => {
    if (!requestId || !/^[a-f\d]{24}$/i.test(requestId)) {
      setError("The payment return link is invalid. Please check your payment history.");
      setStatus("error");
      return;
    }
    const token = getAuthToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    try {
      const response = await apiFetch<PaymentStatusResponse>(
        `/api/payments/requests/${encodeURIComponent(requestId)}/status`,
        { token }
      );
      if (response.data.request.paymentStatus === "PAID") {
        const paidTransaction = response.data.transactions.find(
          (transaction) => transaction.status === "PAID"
        );
        if (paidTransaction) {
          setPaymentAmount({
            amountMinor: paidTransaction.amountMinor,
            currency: paidTransaction.currency,
          });
        }
        setRequestNumber(response.data.request.requestNumber);
        setStatus("paid");
        return;
      }
      if (attempt >= 15) {
        setRequestNumber(response.data.request.requestNumber);
        setStatus("pending");
        return;
      }
      setStatus("loading");
      setAttempt((current) => current + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "We could not verify your payment status."
      );
      setStatus("error");
    }
  }, [requestId, attempt, router]);
  useEffect(() => {
    if (cancelled) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    const run = async () => {
      await checkPayment();
    };
    if (attempt === 0) {
      void run();
    } else {
      timer = setTimeout(() => {
        if (active) void run();
      }, 1000);
    }
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [cancelled, attempt, retryKey, checkPayment]);
  useEffect(() => {
    if (cancelled || status !== "paid") return;
    const redirectTimer = setTimeout(() => {
      router.replace("/dashboard");
    }, 4500);
    return () => clearTimeout(redirectTimer);
  }, [cancelled, status, router]);
  const handleRetry = () => {
    setError("");
    setAttempt(0);
    setStatus("loading");
    setRetryKey((current) => current + 1);
  };
  return (
    <div className="mx-auto flex w-full max-w-2xl items-center justify-center px-4 py-10">
      <Card className="w-full">
        <CardHeader className="text-center">
          {status === "paid" ? (
            <>
              <Badge className="mx-auto w-fit">Payment confirmed</Badge>
              <CardTitle className="text-2xl">Payment successful!</CardTitle>
              <CardDescription>
                Your collection payment has been confirmed.
              </CardDescription>
            </>
          ) : status === "cancelled" ? (
            <>
              <Badge variant="secondary" className="mx-auto w-fit">
                Payment cancelled
              </Badge>
              <CardTitle className="text-2xl">Payment was not completed</CardTitle>
              <CardDescription>
                You cancelled the checkout process. Your collection request remains available.
              </CardDescription>
            </>
          ) : status === "pending" ? (
            <>
              <Badge variant="secondary" className="mx-auto w-fit">
                Verification pending
              </Badge>
              <CardTitle className="text-2xl">Payment is being verified</CardTitle>
              <CardDescription>
                We have not received final confirmation yet. Please check again shortly.
              </CardDescription>
            </>
          ) : status === "error" ? (
            <>
              <Badge variant="destructive" className="mx-auto w-fit">
                Verification issue
              </Badge>
              <CardTitle className="text-2xl">Could not verify payment</CardTitle>
              <CardDescription>{error}</CardDescription>
            </>
          ) : (
            <>
              <Badge variant="secondary" className="mx-auto w-fit">
                Checking payment
              </Badge>
              <CardTitle className="text-2xl">Verifying your payment...</CardTitle>
              <CardDescription>
                Please keep this page open while we confirm your payment.
              </CardDescription>
            </>
          )}
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4 text-center">
          {status === "loading" && (
            <div
              className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"
              aria-label="Loading"
            />
          )}
          {requestNumber && (
            <p className="text-sm text-muted-foreground">
              Request: <span className="font-medium text-foreground">{requestNumber}</span>
            </p>
          )}
          {status === "paid" && paymentAmount && (
            <p className="text-lg font-semibold text-foreground">
              Amount paid: {formatCurrency(paymentAmount.amountMinor / 100, paymentAmount.currency)}
            </p>
          )}
          {status === "paid" && (
            <p className="text-sm text-muted-foreground">
              Your payment status is confirmed by NUVYRA.
            </p>
          )}
          {status === "cancelled" && (
            <p className="text-sm text-muted-foreground">
              No payment confirmation was received from this checkout return.
            </p>
          )}
          {status === "pending" && (
            <Button onClick={handleRetry}>Check payment again</Button>
          )}
          {status === "error" && (
            <Button onClick={handleRetry}>Try again</Button>
          )}
          {requestId && (
            <Button asChild variant="outline" className="w-full">
              <Link href={`/dashboard/requests/${encodeURIComponent(requestId)}`}>
                View collection request
              </Link>
            </Button>
          )}
          <Button asChild variant="ghost" className="w-full">
            <Link href="/dashboard/payments">Go to payment history</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

