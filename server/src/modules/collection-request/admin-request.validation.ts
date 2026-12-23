import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[\da-fA-F]{24}$/, "Must be a valid ID");

const collectionRequestStatusSchema = z.enum([
  "REQUESTED",
  "APPROVED",
  "SCHEDULED",
  "COLLECTED",
  "REJECTED",
  "AWAITING_PAYMENT",
  "PAID",
  "COMPLETED",
  "CANCELLED",
]);

const paymentStatusSchema = z.enum(["UNPAID", "PAID"]);

const requestSortFieldSchema = z.enum([
  "createdAt",
  "preferredPickupDate",
  "confirmedPickupDate",
  "status",
  "requestNumber",
]);

export const collectionRequestIdSchema = z.object({
  id: objectIdSchema,
});

export const collectionRequestListQuerySchema = z
  .object({
    search: z.string().trim().min(1).max(100).optional(),
    status: collectionRequestStatusSchema.optional(),
    paymentStatus: paymentStatusSchema.optional(),
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: requestSortFieldSchema.default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export const approveCollectionRequestSchema = z
  .object({
    operatorId: objectIdSchema,
  })
  .strict();

export const assignCollectionRequestSchema =
  approveCollectionRequestSchema;

export const rejectCollectionRequestSchema = z
  .object({
    reason: z.string().trim().min(1, "Rejection reason is required").max(1000),
  })
  .strict();

export type CollectionRequestListQuery = z.infer<
  typeof collectionRequestListQuerySchema
>;
