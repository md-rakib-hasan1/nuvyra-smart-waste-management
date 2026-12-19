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

export type CreateCollectionRequestInput = z.infer<
  typeof createCollectionRequestSchema
>;
