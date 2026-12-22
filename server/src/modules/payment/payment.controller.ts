import type { Request, Response } from "express";
import type Stripe from "stripe";
import { getStripe, getStripeWebhookSecret } from "../../config/stripe.js";
import {
  ActivePaymentAttemptError,
  getCustomerPaymentHistory,
  getCustomerPaymentStatus,
  getCustomerPaymentTransactionById,
  InvalidPaymentAmountError,
  PaymentRequestNotEligibleError,
  PaymentRequestNotFoundError,
  PaymentTransactionNotFoundError,
  processVerifiedStripeEvent,
  startCustomerCheckout,
} from "./payment.service.js";
import {
  customerPaymentHistoryQuerySchema,
  paymentRequestParamsSchema,
  paymentTransactionParamsSchema,
} from "./payment.validation.js";

const handlePaymentError = (error: unknown, res: Response): void => {
  if (error instanceof PaymentRequestNotFoundError) {
    res.status(404).json({
      success: false,
      message: "Collection request not found",
    });
    return;
  }

  if (error instanceof PaymentRequestNotEligibleError) {
    res.status(409).json({
      success: false,
      message: "Collection request is not eligible for payment",
    });
    return;
  }

  if (error instanceof ActivePaymentAttemptError) {
    res.status(409).json({
      success: false,
      message: "A payment attempt is already active for this request",
    });
    return;
  }

  if (error instanceof InvalidPaymentAmountError) {
    res.status(409).json({
      success: false,
      message: "The saved final fee cannot be charged in the configured currency",
    });
    return;
  }

  console.error(
    "Payment request error:",
    error instanceof Error ? error.name : "Unknown error"
  );
  res.status(500).json({
    success: false,
    message: "Payment request failed",
  });
};

const parseRequestId = (req: Request, res: Response): string | undefined => {
  const parsedParams = paymentRequestParamsSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection request ID",
    });
    return undefined;
  }

  return parsedParams.data.requestId;
};

export const startCheckoutController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  const requestId = parseRequestId(req, res);
  if (!requestId) return;

  try {
    const checkout = await startCustomerCheckout(requestId, req.user.id);

    res.status(201).json({
      success: true,
      message: "Stripe Checkout Session created successfully",
      data: checkout,
    });
  } catch (error) {
    handlePaymentError(error, res);
  }
};

export const getCustomerPaymentStatusController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  const requestId = parseRequestId(req, res);
  if (!requestId) return;

  try {
    const paymentStatus = await getCustomerPaymentStatus(
      requestId,
      req.user.id
    );

    res.status(200).json({
      success: true,
      message: "Payment status retrieved successfully",
      data: paymentStatus,
    });
  } catch (error) {
    handlePaymentError(error, res);
  }
};

export const getCustomerPaymentHistoryController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  const parsedQuery = customerPaymentHistoryQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({
      success: false,
      message: "Invalid payment history filters",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await getCustomerPaymentHistory(req.user.id, parsedQuery.data);
    res.status(200).json({
      success: true,
      message: "Payment history retrieved successfully",
      data: result.transactions,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error(
      "Get customer payment history error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve payment history",
    });
  }
};

export const getCustomerPaymentTransactionByIdController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  const parsedParams = paymentTransactionParamsSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid payment transaction ID",
    });
    return;
  }

  try {
    const transaction = await getCustomerPaymentTransactionById(
      parsedParams.data.transactionId,
      req.user.id
    );
    res.status(200).json({
      success: true,
      message: "Payment transaction retrieved successfully",
      data: transaction,
    });
  } catch (error) {
    if (error instanceof PaymentTransactionNotFoundError) {
      res.status(404).json({
        success: false,
        message: "Payment transaction not found",
      });
      return;
    }
    console.error(
      "Get customer payment transaction error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve payment transaction",
    });
  }
};

export const stripeWebhookController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!Buffer.isBuffer(req.body)) {
    res.status(400).json({
      success: false,
      message: "Stripe webhook body must be raw JSON bytes",
    });
    return;
  }

  const signature = req.get("stripe-signature");
  if (!signature) {
    res.status(400).json({
      success: false,
      message: "Stripe signature is required",
    });
    return;
  }

  let stripe: Stripe;
  let webhookSecret: string;
  try {
    stripe = getStripe();
    webhookSecret = getStripeWebhookSecret();
  } catch (error) {
    console.error(
      "Stripe webhook configuration error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Stripe webhook is not configured",
    });
    return;
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret);
  } catch (error) {
    console.error(
      "Stripe webhook verification error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(400).json({
      success: false,
      message: "Invalid Stripe webhook signature or payload",
    });
    return;
  }

  if (event.livemode) {
    res.status(400).json({
      success: false,
      message: "Live Stripe events are not accepted",
    });
    return;
  }

  try {
    await processVerifiedStripeEvent(event);
    res.status(200).json({ received: true });
  } catch (error) {
    console.error(
      "Stripe webhook processing error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Stripe webhook processing failed",
    });
  }
};
