import type { Request, Response } from "express";
import {
  getUserNotifications,
  markAllUserNotificationsRead,
  markUserNotificationRead,
} from "./notification.service.js";
import {
  notificationIdParamsSchema,
  notificationListQuerySchema,
} from "./notification.validation.js";

export const getUserNotificationsController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  const parsedQuery = notificationListQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({
      success: false,
      message: "Invalid notification filters",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await getUserNotifications(req.user.id, parsedQuery.data);
    res.status(200).json({
      success: true,
      message: "Notifications retrieved successfully",
      data: result,
    });
  } catch (error) {
    console.error(
      "Get notifications error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve notifications",
    });
  }
};

export const markUserNotificationReadController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  const parsedParams = notificationIdParamsSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid notification ID",
    });
    return;
  }

  try {
    const notification = await markUserNotificationRead(
      parsedParams.data.id,
      req.user.id
    );

    if (!notification) {
      res.status(404).json({
        success: false,
        message: "Notification not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: notification,
    });
  } catch (error) {
    console.error(
      "Mark notification read error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to update notification",
    });
  }
};

export const markAllUserNotificationsReadController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  try {
    const updatedCount = await markAllUserNotificationsRead(req.user.id);
    res.status(200).json({
      success: true,
      message: "Notifications marked as read",
      data: { updatedCount },
    });
  } catch (error) {
    console.error(
      "Mark all notifications read error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to update notifications",
    });
  }
};
