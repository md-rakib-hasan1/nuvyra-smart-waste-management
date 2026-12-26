
import mongoose, { Types } from "mongoose";
import Stripe from "stripe";
import {
  getStripe,
  getStripeCheckoutConfiguration,
  StripeAmountConfigurationError,
  toStripeMinorAmount,
} from "../../config/stripe.js";
import CollectionRequestModel from "../../models/collection-request.model.js";
import StripePaymentTransactionModel from "../../models/stripe-payment-transaction.model.js";
import type { CustomerPaymentHistoryQuery } from "./payment.validation.js";
import {
  logNotificationDeliveryFailure,
  notifyCollectionRequestEvent,
} from "../notification/notification.service.js";

export class PaymentRequestNotFoundError extends Error {}
export class PaymentTransactionNotFoundError extends Error {}
export class PaymentRequestNotEligibleError extends Error {}
export class ActivePaymentAttemptError extends Error {}
export class InvalidPaymentAmountError extends Error {}
export class StripePaymentProcessingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripePaymentProcessingError";
  }
}

const notifyPaymentCompletedSafely = async (
  request: {
    requestId: string;
    requestNumber: string;
    customerId: string;
  }
): Promise<void> => {
  let operatorId: string | undefined;

  try {
    const paidRequest = await CollectionRequestModel.findById(
      request.requestId
    ).select({ operatorId: 1 });

    operatorId = paidRequest?.operatorId?.toString();
  } catch (error) {
    logNotificationDeliveryFailure("payment_completed", error);
  }

  try {
    await notifyCollectionRequestEvent("PAYMENT_COMPLETED", {
      ...request,
      ...(operatorId ? { operatorId } : {}),
    });
  } catch (error) {
    logNotificationDeliveryFailure("payment_completed", error);
  }
};

const transactionStatusProjection = {
  status: 1,
  amountMinor: 1,
  currency: 1,
  createdAt: 1,
} as const;

const customerPaymentTransactionProjection = {
  requestId: 1,
  customerId: 1,
  requestNumber: 1,
  amountMinor: 1,
  currency: 1,
  paymentMethod: 1,
  status: 1,
  paidAt: 1,
  createdAt: 1,
} as const;

const minorAmountToMajor = (amountMinor: number, currency: string): number => {
  const fractionDigits = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).resolvedOptions().maximumFractionDigits;

  if (fractionDigits === undefined) {
    throw new RangeError("Currency precision is unavailable");
  }

  return amountMinor / 10 ** fractionDigits;
};

const toCustomerPaymentTransaction = (transaction: {
  _id: Types.ObjectId;
  requestId: Types.ObjectId;
  requestNumber: string;
  amountMinor: number;
  currency: string;
  paymentMethod?: string | null | undefined;
  status: string;
  paidAt?: Date | undefined;
  createdAt: Date;
}) => ({
  id: transaction._id.toString(),
  requestId: transaction.requestId.toString(),
  requestNumber: transaction.requestNumber,
  amount: minorAmountToMajor(transaction.amountMinor, transaction.currency),
  currency: transaction.currency,
  paymentMethod: transaction.paymentMethod ?? null,
  paymentGateway: "Stripe" as const,
  status: transaction.status,
  paidAt: transaction.paidAt ?? null,
  createdAt: transaction.createdAt,
});

export const getCustomerPaymentHistory = async (
  customerId: string,
  query: CustomerPaymentHistoryQuery
) => {
  const skip = (query.page - 1) * query.limit;

  const [result] = await StripePaymentTransactionModel.aggregate([
    { $match: { customerId } },
    {
      $lookup: {
        from: CollectionRequestModel.collection.name,
        let: {
          requestId: "$requestId",
          transactionCustomerId: "$customerId",
        },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$_id", "$$requestId"] },
                  { $eq: ["$customerId", "$$transactionCustomerId"] },
                ],
              },
            },
          },
          { $project: { _id: 0, requestNumber: 1 } },
        ],
        as: "ownedRequest",
      },
    },
    { $match: { "ownedRequest.0": { $exists: true } } },
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $facet: {
        transactions: [
          { $skip: skip },
          { $limit: query.limit },
          {
            $project: {
              ...customerPaymentTransactionProjection,
              requestNumber: {
                $arrayElemAt: ["$ownedRequest.requestNumber", 0],
              },
            },
          },
        ],
        total: [{ $count: "count" }],
      },
    },
  ]);

  const transactions = (result?.transactions ?? []).map(
    (transaction: {
      _id: Types.ObjectId;
      requestId: Types.ObjectId;
      requestNumber: string;
      amountMinor: number;
      paymentMethod?: string | null | undefined;
      currency: string;
      status: string;
      paidAt?: Date;
      createdAt: Date;
    }) => toCustomerPaymentTransaction(transaction)
  );

  const total = result?.total?.[0]?.count ?? 0;

  return {
    transactions,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
};

export const getCustomerPaymentTransactionById = async (
  transactionId: string,
  customerId: string
) => {
  const transaction = await StripePaymentTransactionModel.findOne({
    _id: transactionId,
    customerId,
  }).select(customerPaymentTransactionProjection);

  if (!transaction) throw new PaymentTransactionNotFoundError();

  const ownedRequest = await CollectionRequestModel.findOne({
    _id: transaction.requestId,
    customerId,
  }).select({ requestNumber: 1 });

  if (!ownedRequest) throw new PaymentTransactionNotFoundError();

  return toCustomerPaymentTransaction({
    _id: transaction._id,
    requestId: transaction.requestId,
    requestNumber: ownedRequest.requestNumber,
    amountMinor: transaction.amountMinor,
    currency: transaction.currency,
    paymentMethod: transaction.paymentMethod,
    status: transaction.status,
    paidAt: transaction.paidAt,
    createdAt: transaction.createdAt,
  });
};

const appendCheckoutQueryParameter = (
  url: string,
  key: string,
  value: string,
): string => {
  const hashIndex = url.indexOf("#");
  const baseUrl = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : "";
  const separator = baseUrl.includes("?")
    ? baseUrl.endsWith("?") || baseUrl.endsWith("&")
      ? ""
      : "&"
    : "?";
  return `${baseUrl}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}${hash}`;
};

export const startCustomerCheckout = async (
  requestId: string,
  customerId: string,
  stripeClient?: Stripe
) => {
  const request = await CollectionRequestModel.findOne({
    _id: requestId,
    customerId,
  });

  if (!request) {
    throw new PaymentRequestNotFoundError();
  }

  if (
    request.status !== "AWAITING_PAYMENT" ||
    request.paymentStatus === "PAID" ||
    typeof request.finalCollectionFee !== "number" ||
    !Number.isFinite(request.finalCollectionFee)
  ) {
    throw new PaymentRequestNotEligibleError();
  }

  const configuration = getStripeCheckoutConfiguration();
  let amountMinor: number;

  try {
    amountMinor = toStripeMinorAmount(
      request.finalCollectionFee,
      configuration.currency
    );
  } catch (error) {
    if (error instanceof StripeAmountConfigurationError) {
      throw new InvalidPaymentAmountError();
    }

    throw error;
  }

  const stripe = stripeClient ?? getStripe();
  const transactionId = new Types.ObjectId();

  const claimedRequest = await CollectionRequestModel.findOneAndUpdate(
    {
      _id: request._id,
      customerId,
      status: "AWAITING_PAYMENT",
      paymentStatus: "UNPAID",
      activePaymentTransactionId: { $exists: false },
    },
    { $set: { activePaymentTransactionId: transactionId } },
    { new: true }
  );

  if (!claimedRequest) {
    throw new ActivePaymentAttemptError();
  }

  try {
    await StripePaymentTransactionModel.create({
      _id: transactionId,
      requestId: request._id,
      customerId,
      requestNumber: request.requestNumber,
      amountMinor,
      currency: configuration.currency,
      status: "CREATING",
    });

    const metadata = {
      transactionId: transactionId.toHexString(),
      requestId: request._id.toString(),
      customerId,
    };

    const checkoutSession = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        success_url: appendCheckoutQueryParameter(configuration.successUrl, "request_id", request._id.toString()),
        cancel_url: appendCheckoutQueryParameter(configuration.cancelUrl, "request_id", request._id.toString()),
        client_reference_id: transactionId.toHexString(),
        customer_email: request.customerEmail,
        metadata,
        payment_intent_data: { metadata },
        line_items: [
          {
            price_data: {
              currency: configuration.currency,
              unit_amount: amountMinor,
              product_data: {
                name: `NUVYRA collection ${request.requestNumber}`,
              },
            },
            quantity: 1,
          },
        ],
      },
      { idempotencyKey: transactionId.toHexString() }
    );

    if (!checkoutSession.url) {
      throw new Error("Stripe did not return a Checkout URL");
    }

    const paymentIntentId =
      typeof checkoutSession.payment_intent === "string"
        ? checkoutSession.payment_intent
        : undefined;

    const savedTransaction = await StripePaymentTransactionModel.updateOne(
      { _id: transactionId, status: "CREATING" },
      {
        $set: {
          stripeCheckoutSessionId: checkoutSession.id,
          ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
          status: "PENDING",
        },
      }
    );

    if (savedTransaction.modifiedCount !== 1) {
      throw new Error("Unable to save the Stripe Checkout Session");
    }

    return {
      transactionId: transactionId.toHexString(),
      checkoutUrl: checkoutSession.url,
      amountMinor,
      currency: configuration.currency,
      status: "PENDING" as const,
    };
  } catch (error) {
    await Promise.all([
      StripePaymentTransactionModel.updateOne(
        { _id: transactionId, status: { $in: ["CREATING", "PENDING"] } },
        { $set: { status: "FAILED" } }
      ),
      CollectionRequestModel.updateOne(
        {
          _id: request._id,
          customerId,
          status: "AWAITING_PAYMENT",
          activePaymentTransactionId: transactionId,
        },
        { $unset: { activePaymentTransactionId: "" } }
      ),
    ]);

    throw error;
  }
};

export const getCustomerPaymentStatus = async (
  requestId: string,
  customerId: string
) => {
  const request = await CollectionRequestModel.findOne({
    _id: requestId,
    customerId,
  }).select({
    requestNumber: 1,
    status: 1,
    paymentStatus: 1,
    finalCollectionFee: 1,
  });

  if (!request) {
    throw new PaymentRequestNotFoundError();
  }

  const transactions = await StripePaymentTransactionModel.find({
    requestId: request._id,
    customerId,
  })
    .select(transactionStatusProjection)
    .sort({ createdAt: -1 });

  return {
    request: {
      id: request._id.toString(),
      requestNumber: request.requestNumber,
      status: request.status,
      paymentStatus: request.paymentStatus,
      finalCollectionFee: request.finalCollectionFee,
    },
    transactions: transactions.map((transaction) => ({
      id: transaction._id.toString(),
      status: transaction.status,
      amountMinor: transaction.amountMinor,
      currency: transaction.currency,
      createdAt: transaction.createdAt,
    })),
  };
};

const isCheckoutSessionEvent = (
  event: Stripe.Event
): event is Stripe.Event & {
  data: { object: Stripe.Checkout.Session };
} =>
  event.type === "checkout.session.completed" ||
  event.type === "checkout.session.async_payment_succeeded" ||
  event.type === "checkout.session.async_payment_failed" ||
  event.type === "checkout.session.expired";

export const processVerifiedStripeEvent = async (
  event: Stripe.Event
): Promise<void> => {
  if (!isCheckoutSessionEvent(event)) {
    return;
  }

  const checkoutSession = event.data.object;
  const transactionId = checkoutSession.metadata?.transactionId;

  const isPaidEvent =
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded";

  if (!transactionId || !Types.ObjectId.isValid(transactionId)) {
    return;
  }

  const session = await mongoose.startSession();

  let paymentNotification:
    | {
        requestId: string;
        requestNumber: string;
        customerId: string;
      }
    | undefined;

  try {
    await session.withTransaction(async () => {
      const transaction = await StripePaymentTransactionModel.findById(
        transactionId
      ).session(session);

      if (
        !transaction ||
        transaction.processedWebhookEventIds.includes(event.id) ||
        transaction.requestId.toString() !== checkoutSession.metadata?.requestId ||
        transaction.customerId !== checkoutSession.metadata?.customerId ||
        (transaction.stripeCheckoutSessionId !== undefined &&
          transaction.stripeCheckoutSessionId !== checkoutSession.id)
      ) {
        return;
      }

      const isFailedEvent =
        event.type === "checkout.session.async_payment_failed";
      const isCancelledEvent = event.type === "checkout.session.expired";

      if (isPaidEvent && checkoutSession.mode !== "payment") {
        throw new StripePaymentProcessingError(
          "Successful Checkout Session must use payment mode"
        );
      }

      if (isPaidEvent && checkoutSession.payment_status !== "paid") {
        await StripePaymentTransactionModel.updateOne(
          {
            _id: transaction._id,
            processedWebhookEventIds: { $ne: event.id },
          },
          { $addToSet: { processedWebhookEventIds: event.id } },
          { session }
        );

        return;
      }

      if (isPaidEvent) {
        const amountMatches =
          checkoutSession.amount_total === transaction.amountMinor &&
          checkoutSession.currency === transaction.currency;

        if (!amountMatches) {
          await StripePaymentTransactionModel.updateOne(
            {
              _id: transaction._id,
              processedWebhookEventIds: { $ne: event.id },
            },
            {
              $set: { status: "FAILED" },
              $addToSet: { processedWebhookEventIds: event.id },
            },
            { session }
          );

          await CollectionRequestModel.updateOne(
            {
              _id: transaction.requestId,
              customerId: transaction.customerId,
              activePaymentTransactionId: transaction._id,
              status: "AWAITING_PAYMENT",
              paymentStatus: "UNPAID",
            },
            { $unset: { activePaymentTransactionId: "" } },
            { session }
          );

          return;
        }

        if (transaction.status === "PAID") {
          await StripePaymentTransactionModel.updateOne(
            {
              _id: transaction._id,
              processedWebhookEventIds: { $ne: event.id },
            },
            { $addToSet: { processedWebhookEventIds: event.id } },
            { session }
          );

          return;
        }

        const requestUpdate = await CollectionRequestModel.updateOne(
          {
            _id: transaction.requestId,
            customerId: transaction.customerId,
            activePaymentTransactionId: transaction._id,
            status: "AWAITING_PAYMENT",
            paymentStatus: "UNPAID",
          },
          {
            $set: { status: "PAID", paymentStatus: "PAID" },
            $unset: { activePaymentTransactionId: "" },
          },
          { session }
        );

        if (requestUpdate.modifiedCount !== 1) {
          throw new StripePaymentProcessingError(
            "Unable to update the CollectionRequest for a verified payment"
          );
        }

        const paymentIntentId =
          typeof checkoutSession.payment_intent === "string"
            ? checkoutSession.payment_intent
            : undefined;

        const transactionUpdate =
          await StripePaymentTransactionModel.updateOne(
            {
              _id: transaction._id,
              processedWebhookEventIds: { $ne: event.id },
            },
            {
              $set: {
                status: "PAID",
                paidAt: new Date(),
                stripeCheckoutSessionId: checkoutSession.id,
                ...(paymentIntentId
                  ? { stripePaymentIntentId: paymentIntentId }
                  : {}),
              },
              $addToSet: { processedWebhookEventIds: event.id },
            },
            { session }
          );

        if (transactionUpdate.modifiedCount !== 1) {
          throw new StripePaymentProcessingError(
            "Unable to record the processed Stripe payment event"
          );
        }

        paymentNotification = {
          requestId: transaction.requestId.toString(),
          requestNumber: transaction.requestNumber,
          customerId: transaction.customerId,
        };

        return;
      }

      if (isFailedEvent || isCancelledEvent) {
        if (transaction.status !== "PAID") {
          await StripePaymentTransactionModel.updateOne(
            {
              _id: transaction._id,
              processedWebhookEventIds: { $ne: event.id },
            },
            {
              $set: {
                status: isFailedEvent ? "FAILED" : "CANCELLED",
                stripeCheckoutSessionId: checkoutSession.id,
              },
              $addToSet: { processedWebhookEventIds: event.id },
            },
            { session }
          );

          await CollectionRequestModel.updateOne(
            {
              _id: transaction.requestId,
              customerId: transaction.customerId,
              activePaymentTransactionId: transaction._id,
              status: "AWAITING_PAYMENT",
              paymentStatus: "UNPAID",
            },
            { $unset: { activePaymentTransactionId: "" } },
            { session }
          );
        }
      }
    });

    // Retrieve the actual payment method after the PAID transaction commits.
    if (paymentNotification && checkoutSession.payment_status === "paid") {
      const paymentIntentId =
        typeof checkoutSession.payment_intent === "string"
          ? checkoutSession.payment_intent
          : undefined;
      if (paymentIntentId) {
        try {
          const paymentIntent = await getStripe().paymentIntents.retrieve(
            paymentIntentId,
            { expand: ["latest_charge"] }
          );
          const latestCharge = paymentIntent.latest_charge;
          const paymentMethod =
            latestCharge && typeof latestCharge !== "string"
              ? latestCharge.payment_method_details?.type ?? null
              : null;
          if (paymentMethod) {
            await StripePaymentTransactionModel.updateOne(
              {
                _id: transactionId,
                status: "PAID",
                stripePaymentIntentId: paymentIntentId,
              },
              { $set: { paymentMethod } }
            );
          }
        } catch (error) {
          console.error(
            "Stripe payment method retrieval failed:",
            error instanceof Error ? error.name : "Unknown error"
          );
        }
      }
    }
    if (paymentNotification) {
      await notifyPaymentCompletedSafely(paymentNotification);
    }
  } finally {
    await session.endSession();
  }
};
