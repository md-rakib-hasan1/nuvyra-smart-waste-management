import type { ClientSession } from "mongoose";
import { ObjectId, type Document } from "mongodb";
import { getAuthDatabase } from "../../config/auth.js";
import NotificationModel, {
  type NotificationType,
} from "../../models/notification.model.js";
import type { NotificationListQuery } from "./notification.validation.js";

interface AuthAdminDocument extends Document {
  _id: ObjectId;
}

export interface RequestNotificationSource {
  requestId: string;
  requestNumber: string;
  customerId: string;
  operatorId?: string;
}

export type CollectionRequestNotificationEvent =
  | "APPROVED"
  | "REJECTED"
  | "PICKUP_SCHEDULED"
  | "WASTE_COLLECTED"
  | "PAYMENT_COMPLETED"
  | "REQUEST_COMPLETED";

interface NotificationCopy {
  title: string;
  message: (number: string) => string;
}

const notificationCopy: Record<
  CollectionRequestNotificationEvent,
  NotificationCopy & { type: NotificationType }
> = {
  APPROVED: {
    type: "COLLECTION_REQUEST_APPROVED",
    title: "Collection request approved",
    message: (number) => `Your collection request ${number} was approved.`,
  },
  REJECTED: {
    type: "COLLECTION_REQUEST_REJECTED",
    title: "Collection request rejected",
    message: (number) => `Your collection request ${number} was rejected.`,
  },
  PICKUP_SCHEDULED: {
    type: "PICKUP_SCHEDULED",
    title: "Pickup scheduled",
    message: (number) => `Pickup for collection request ${number} was scheduled.`,
  },
  WASTE_COLLECTED: {
    type: "WASTE_COLLECTED",
    title: "Waste collected",
    message: (number) => `Waste collection for request ${number} was recorded.`,
  },
  PAYMENT_COMPLETED: {
    type: "PAYMENT_COMPLETED",
    title: "Payment completed",
    message: (number) => `Payment for collection request ${number} was completed.`,
  },
  REQUEST_COMPLETED: {
    type: "REQUEST_COMPLETED",
    title: "Collection request completed",
    message: (number) => `Collection request ${number} is complete.`,
  },
};

export const logNotificationDeliveryFailure = (
  event: string,
  error: unknown
): void => {
  const errorName =
    error instanceof Error && /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(error.name)
      ? error.name
      : "UnknownError";
  console.error(`Notification delivery failed for ${event}: ${errorName}`);
};

const deliverNotificationsSafely = async (
  event: string,
  deliveries: Promise<void>[]
): Promise<void> => {
  const results = await Promise.allSettled(deliveries);

  for (const result of results) {
    if (result.status === "rejected") {
      logNotificationDeliveryFailure(event, result.reason);
    }
  }
};

const getActiveAdminIds = async (): Promise<string[]> => {
  const admins = await getAuthDatabase()
    .collection<AuthAdminDocument>("user")
    .find(
      { role: "admin", isActive: { $ne: false } },
      { projection: { _id: 1 } }
    )
    .toArray();

  return admins.map(({ _id }) => _id.toHexString());
};

export const createNotificationOnce = async (
  recipientId: string,
  eventType: NotificationType,
  request: Pick<RequestNotificationSource, "requestId" | "requestNumber">,
  eventKey = "request",
  session?: ClientSession,
  copyOverride?: NotificationCopy
): Promise<void> => {
  const copy = copyOverride ??
    (eventType === "COLLECTION_REQUEST_CREATED"
      ? {
          title: "New collection request",
          message: (number: string) =>
            `Collection request ${number} was submitted.`,
        }
      : Object.values(notificationCopy).find(
          (entry) => entry.type === eventType
        ));

  if (!copy) {
    throw new Error(`Notification copy is missing for event ${eventType}`);
  }

  const deduplicationKey = [
    eventType,
    request.requestId,
    eventKey,
    recipientId,
  ].join(":");

  try {
    await NotificationModel.updateOne(
      { deduplicationKey },
      {
        $setOnInsert: {
          recipientId,
          type: eventType,
          title: copy.title,
          message: copy.message(request.requestNumber),
          requestId: request.requestId,
          requestNumber: request.requestNumber,
          deduplicationKey,
          isRead: false,
        },
      },
      {
        upsert: true,
        setDefaultsOnInsert: true,
        ...(session ? { session } : {}),
      }
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return;
    }

    throw error;
  }
};

export const notifyAdminsOfNewCollectionRequest = async (
  request: Pick<RequestNotificationSource, "requestId" | "requestNumber">,
  resolveAdminIds: () => Promise<string[]> = getActiveAdminIds
): Promise<void> => {
  try {
    const adminIds = await resolveAdminIds();
    await deliverNotificationsSafely(
      "collection_request_created",
      adminIds.map((adminId) =>
        createNotificationOnce(
          adminId,
          "COLLECTION_REQUEST_CREATED",
          request
        )
      )
    );
  } catch (error) {
    logNotificationDeliveryFailure("collection_request_created", error);
  }
};

export const notifyCollectionRequestEvent = async (
  event: CollectionRequestNotificationEvent,
  request: RequestNotificationSource,
  eventKey = "request",
  session?: ClientSession
): Promise<void> => {
  const recipientNotifications: Array<{
    recipientId: string;
    copyOverride?: NotificationCopy;
  }> = [{ recipientId: request.customerId }];

  if (event === "APPROVED" && request.operatorId) {
    recipientNotifications.push({
      recipientId: request.operatorId,
      copyOverride: {
        title: "Collection request assigned",
        message: (number) =>
          `Collection request ${number} was approved and assigned to you.`,
      },
    });
  } else if (event === "PAYMENT_COMPLETED" && request.operatorId) {
    recipientNotifications.push({ recipientId: request.operatorId });
  }

  const copy = notificationCopy[event];
  await deliverNotificationsSafely(
    event.toLowerCase(),
    recipientNotifications.map(({ recipientId, copyOverride }) =>
      createNotificationOnce(
        recipientId,
        copy.type,
        request,
        eventKey,
        session,
        copyOverride
      )
    )
  );
};

const notificationProjection = {
  type: 1,
  title: 1,
  message: 1,
  requestId: 1,
  requestNumber: 1,
  isRead: 1,
  readAt: 1,
  createdAt: 1,
} as const;

export const getUserNotifications = async (
  recipientId: string,
  query: NotificationListQuery
) => {
  const filter: { recipientId: string; isRead?: boolean } = { recipientId };

  if (query.unreadOnly === "true") {
    filter.isRead = false;
  }

  if (query.unreadOnly === "false") {
    filter.isRead = true;
  }

  const skip = (query.page - 1) * query.limit;
  const [notifications, total] = await Promise.all([
    NotificationModel.find(filter)
      .select(notificationProjection)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    NotificationModel.countDocuments(filter),
  ]);

  return {
    notifications,
    page: query.page,
    limit: query.limit,
    total,
  };
};

export const markUserNotificationRead = (
  notificationId: string,
  recipientId: string
) =>
  NotificationModel.findOneAndUpdate(
    { _id: notificationId, recipientId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true, runValidators: true }
  ).select(notificationProjection);

export const markAllUserNotificationsRead = async (
  recipientId: string
): Promise<number> => {
  const result = await NotificationModel.updateMany(
    { recipientId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );

  return result.modifiedCount;
};
