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
]);

const paymentStatusSchema = z.enum(["UNPAID", "PAID"]);

export const collectionRequestIdSchema = z.object({
  id: objectIdSchema,
});

export const collectionRequestListQuerySchema = z
  .object({
    search: z.string().trim().min(1).max(100).optional(),
    status: collectionRequestStatusSchema.optional(),
    paymentStatus: paymentStatusSchema.optional(),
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
