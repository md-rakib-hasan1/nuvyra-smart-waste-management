import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[\da-fA-F]{24}$/, "Must be a valid ID");

const requestWasteCategorySchema = z
  .object({
    categoryId: objectIdSchema,
    estimatedWeightKg: z.number().positive().finite(),
    description: z.string().trim().max(500).optional(),
    imageReference: z.string().trim().min(1).max(2048).optional(),
  })
  .strict();

export const createCollectionRequestSchema = z
  .object({
    wasteCategories: z
      .array(requestWasteCategorySchema)
      .min(1, "Select at least one waste category")
      .refine(
        (categories) =>
          new Set(categories.map(({ categoryId }) => categoryId.toLowerCase()))
            .size === categories.length,
        "Each waste category can only be selected once"
      ),
    collectionAreaId: objectIdSchema,
    pickupAddress: z.string().trim().min(1).max(500),
    preferredPickupDate: z.iso.date(),
    preferredTimeSlot: z.string().trim().min(1).max(100),
    additionalInstructions: z.string().trim().max(1000).optional(),
  })
  .strict();

export const collectionRequestIdSchema = z.object({
  id: objectIdSchema,
});

const collectionRequestStatusSchema = z.enum([
  "REQUESTED",
  "APPROVED",
  "SCHEDULED",
  "COLLECTED",
  "REJECTED",
  "AWAITING_PAYMENT",
  "PAID",
  "COMPLETED",
  // Customer cancellable outcome; added here so the customer's own list
  // can filter requests they cancelled.
  "CANCELLED",
]);

/**
 * Query schema for the customer's own request list (`GET /mine`).
 * Mirrors the admin/operator list conventions (status enum, paging bounds
 * and sort order) plus `CANCELLED` for requests the customer cancelled,
 * but only sorts by date and searches by request number. `customerId` is
 * never accepted here — it always comes from the authenticated session.
 */
export const customerCollectionRequestListQuerySchema = z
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
      ])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export type CustomerCollectionRequestListQuery = z.infer<
  typeof customerCollectionRequestListQuerySchema
>;

export type CreateCollectionRequestInput = z.infer<
  typeof createCollectionRequestSchema
>;
