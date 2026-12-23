
import mongoose, { Schema, Types, type Model } from "mongoose";

export type StripePaymentTransactionStatus =
  | "CREATING"
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED";

interface StripePaymentTransaction {
  requestId: Types.ObjectId;
  customerId: string;
  requestNumber: string;
  stripeCheckoutSessionId?: string;
  stripePaymentIntentId?: string;
  paymentMethod?: string | null;
  amountMinor: number;
  currency: string;
  status: StripePaymentTransactionStatus;
  paidAt?: Date;
  processedWebhookEventIds: string[];
  createdAt: Date;
}

const stripePaymentTransactionSchema =
  new Schema<StripePaymentTransaction>(
    {
      requestId: {
        type: Schema.Types.ObjectId,
        ref: "CollectionRequest",
        required: true,
        index: true,
      },
      customerId: {
        type: String,
        required: true,
        index: true,
      },
      requestNumber: {
        type: String,
        required: true,
      },
      stripeCheckoutSessionId: {
        type: String,
        unique: true,
        sparse: true,
      },
      stripePaymentIntentId: {
        type: String,
      },
      paymentMethod: {
        type: String,
        default: null,
      },
      amountMinor: {
        type: Number,
        required: true,
        min: 1,
      },
      currency: {
        type: String,
        required: true,
        lowercase: true,
      },
      paidAt: {
        type: Date,
        index: true,
      },
      status: {
        type: String,
        enum: ["CREATING", "PENDING", "PAID", "FAILED", "CANCELLED"],
        required: true,
        default: "CREATING",
      },
      processedWebhookEventIds: {
        type: [String],
        default: [],
      },
    },
    { timestamps: true }
  );

const StripePaymentTransactionModel =
  (mongoose.models.StripePaymentTransaction as
    | Model<StripePaymentTransaction>
    | undefined) ??
  mongoose.model<StripePaymentTransaction>(
    "StripePaymentTransaction",
    stripePaymentTransactionSchema
  );

export default StripePaymentTransactionModel;
