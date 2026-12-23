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

export const assignedCollectionRequestListQuerySchema = z
  .object({
    search: z.string().trim().min(1).max(100).optional(),
    status: collectionRequestStatusSchema.optional(),
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z
      .enum([
        "createdAt",
        "preferredPickupDate",
        "confirmedPickupDate",
        "collectionDate",
        "status",
        "requestNumber",
      ])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export type AssignedCollectionRequestListQuery = z.infer<
  typeof assignedCollectionRequestListQuerySchema
>;

export const assignedCollectionRequestIdSchema = z.object({
  id: objectIdSchema,
});

export const assignedRecyclingCategoryParamsSchema = z.object({
  id: objectIdSchema,
  categoryId: objectIdSchema,
});

export const scheduleAssignedCollectionRequestSchema = z
  .object({
    confirmedPickupDate: z.iso.date(),
    confirmedPickupTimeSlot: z.string().trim().min(1).max(100),
  })
  .strict();

export const collectAssignedCollectionRequestSchema = z
  .object({
    wasteCategories: z
      .array(
        z
          .object({
            categoryId: objectIdSchema,
            actualCollectedWeightKg: z.number().nonnegative().finite(),
          })
          .strict()
      )
      .min(1)
      .refine(
        (categories) =>
          new Set(
            categories.map(({ categoryId }) => categoryId.toLowerCase())
          ).size === categories.length,
        "Each waste category can only be recorded once"
      ),
    collectionProofImageReference: z.string().trim().min(1).max(2048).optional(),
    collectionNotes: z.string().trim().max(1000).optional(),
    collectionDate: z.iso.date(),
  })
  .strict();

export const recordAssignedCollectionRecyclingSchema = z
  .object({
    wasteCategories: z
      .array(
        z
          .object({
            categoryId: objectIdSchema,
            recyclableWeightKg: z.number().nonnegative().finite(),
            nonRecyclableWeightKg: z.number().nonnegative().finite(),
            processingNotes: z.string().trim().max(1000).optional(),
          })
          .strict()
      )
      .min(1)
      .refine(
        (categories) =>
          new Set(
            categories.map(({ categoryId }) => categoryId.toLowerCase())
          ).size === categories.length,
        "Each waste category can only be recorded once"
      ),
  })
  .strict();

export const calculateFinalFeeBodySchema = z.object({}).strict().optional();

export type RecordAssignedCollectionRecyclingInput = z.infer<
  typeof recordAssignedCollectionRecyclingSchema
>;
export type ScheduleAssignedCollectionRequestInput = z.infer<
  typeof scheduleAssignedCollectionRequestSchema
>;
export type CollectAssignedCollectionRequestInput = z.infer<
  typeof collectAssignedCollectionRequestSchema
>;
