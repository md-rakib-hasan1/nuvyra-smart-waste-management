import mongoose, { Schema, Types } from "mongoose";

interface CollectionRequestWasteCategory {
  categoryId: Types.ObjectId;
  estimatedWeightKg: number;
  actualCollectedWeightKg?: number;
  description?: string;
  imageReference?: string;
  pricePerKgSnapshot: number;
}

interface CollectionRequest {
  requestNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  wasteCategories: CollectionRequestWasteCategory[];
  collectionAreaId: Types.ObjectId;
  collectionAreaCity: string;
  operatorId?: string;
  activePaymentTransactionId?: Types.ObjectId;
  rejectionReason?: string;
  confirmedPickupDate?: Date;
  confirmedPickupTimeSlot?: string;
  collectionProofImageReference?: string;
  collectionNotes?: string;
  collectionDate?: Date;
  pickupAddress: string;
  preferredPickupDate: Date;
  preferredTimeSlot: string;
  additionalInstructions?: string;
  estimatedCollectionFee: number;
  finalCollectionFee?: number;
  status: string;
  paymentStatus: string;
}

const wasteCategorySchema = new Schema<CollectionRequestWasteCategory>(
  {
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "WasteCategory",
      required: true,
    },
    estimatedWeightKg: {
      type: Number,
      required: true,
      validate: {
        validator: (weight: number) => weight > 0,
        message: "Estimated weight must be greater than 0",
      },
    },
    actualCollectedWeightKg: {
      type: Number,
      min: [0, "Actual collected weight cannot be negative"],
    },
    description: {
      type: String,
      trim: true,
    },
    imageReference: {
      type: String,
      trim: true,
    },
    pricePerKgSnapshot: {
      type: Number,
      required: true,
      min: [0, "Price per kg cannot be negative"],
    },
  },
  { _id: false }
);

const collectionRequestSchema = new Schema<CollectionRequest>(
  {
    requestNumber: {
      type: String,
      required: true,
      unique: true,
    },
    customerId: {
      type: String,
      required: true,
      index: true,
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
    },
    customerEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    wasteCategories: {
      type: [wasteCategorySchema],
      required: true,
      validate: {
        validator: (categories: CollectionRequestWasteCategory[]) =>
          categories.length > 0,
        message: "At least one waste category is required",
      },
    },
    collectionAreaId: {
      type: Schema.Types.ObjectId,
      ref: "CollectionArea",
      required: true,
    },
    collectionAreaCity: {
      type: String,
      required: true,
      trim: true,
    },
    operatorId: {
      type: String,
      trim: true,
    },
    activePaymentTransactionId: {
      type: Schema.Types.ObjectId,
      ref: "StripePaymentTransaction",
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    confirmedPickupDate: {
      type: Date,
    },
    confirmedPickupTimeSlot: {
      type: String,
      trim: true,
    },
    collectionProofImageReference: {
      type: String,
      trim: true,
    },
    collectionNotes: {
      type: String,
      trim: true,
    },
    collectionDate: {
      type: Date,
    },
    pickupAddress: {
      type: String,
      required: true,
      trim: true,
    },
    preferredPickupDate: {
      type: Date,
      required: true,
    },
    preferredTimeSlot: {
      type: String,
      required: true,
      trim: true,
    },
    additionalInstructions: {
      type: String,
      trim: true,
      default: "",
    },
    estimatedCollectionFee: {
      type: Number,
      required: true,
      min: [0, "Estimated collection fee cannot be negative"],
    },
    finalCollectionFee: {
      type: Number,
      min: [0, "Final collection fee cannot be negative"],
    },
    status: {
      type: String,
      default: "REQUESTED",
      required: true,
    },
    paymentStatus: {
      type: String,
      default: "UNPAID",
      enum: ["UNPAID", "PAID"],
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

const CollectionRequestModel = mongoose.model<CollectionRequest>(
  "CollectionRequest",
  collectionRequestSchema
);

export default CollectionRequestModel;
