import { z } from "zod";

export const notificationListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    unreadOnly: z.enum(["true", "false"]).optional(),
  })
  .strict();

export const notificationIdParamsSchema = z.object({
  id: z.string().regex(/^[\da-fA-F]{24}$/, "Invalid notification ID"),
});

export type NotificationListQuery = z.infer<
  typeof notificationListQuerySchema
>;
