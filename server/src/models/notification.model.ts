import mongoose, { Schema } from "mongoose";

export const notificationTypes = [
  "COLLECTION_REQUEST_CREATED",
  "COLLECTION_REQUEST_APPROVED",
  "COLLECTION_REQUEST_REJECTED",
  "PICKUP_SCHEDULED",
  "WASTE_COLLECTED",
  "PAYMENT_COMPLETED",
  "REQUEST_COMPLETED",
] as const;

export type NotificationType = (typeof notificationTypes)[number];

interface Notification {
  recipientId: string;
  type: NotificationType;
  title: string;
  message: string;
  requestId: string;
  requestNumber: string;
  deduplicationKey: string;
  isRead: boolean;
  readAt?: Date;
}

const notificationSchema = new Schema<Notification>(
  {
    recipientId: {
      type: String,
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: notificationTypes,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    requestId: {
      type: String,
      required: true,
    },
    requestNumber: {
      type: String,
      required: true,
    },
    deduplicationKey: {
      type: String,
      required: true,
      unique: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      required: true,
    },
    readAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ recipientId: 1, createdAt: -1 });

const NotificationModel = mongoose.model<Notification>(
  "Notification",
  notificationSchema
);

export default NotificationModel;
