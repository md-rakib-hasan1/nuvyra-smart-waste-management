import { z } from "zod";

export const collectionAreaIdSchema = z.object({
  id: z.string().regex(/^[\da-fA-F]{24}$/, "Invalid collection area ID"),
});

export const collectionAreaListQuerySchema = z
  .object({
    search: z.string().trim().min(1).max(100).optional(),
    isActive: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z
      .enum(["name", "city", "createdAt", "updatedAt"])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export const createCollectionAreaSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Collection area name is required")
      .max(100, "Collection area name cannot exceed 100 characters"),
    city: z
      .string()
      .trim()
      .min(1, "Collection area city is required")
      .max(100, "Collection area city cannot exceed 100 characters"),
    description: z
      .string()
      .trim()
      .max(500, "Description cannot exceed 500 characters")
      .optional(),
  })
  .strict();

export const updateCollectionAreaSchema = createCollectionAreaSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required to update collection area",
  });

export type CreateCollectionAreaInput = z.infer<
  typeof createCollectionAreaSchema
>;
export type CollectionAreaListQuery = z.infer<
  typeof collectionAreaListQuerySchema
>;
export type UpdateCollectionAreaInput = z.infer<
  typeof updateCollectionAreaSchema
>;
