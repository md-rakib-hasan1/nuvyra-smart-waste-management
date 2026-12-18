
import { z } from "zod";

export const categoryIdSchema = z.object({
  id: z.string().regex(/^[\da-fA-F]{24}$/, "Invalid category ID"),
});

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters")
    .max(50, "Category name cannot exceed 50 characters"),

  slug: z
    .string()
    .trim()
    .min(2, "Category slug must be at least 2 characters")
    .max(60, "Category slug cannot exceed 60 characters")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain lowercase letters, numbers, and hyphens only"
    ),

  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(500, "Description cannot exceed 500 characters"),

  pricePerKg: z
    .number()
    .positive("Price per kg must be greater than 0"),

  imageUrl: z
    .string()
    .trim()
    .url("Please provide a valid image URL")
    .optional()
    .or(z.literal("")),
});


export const updateCategorySchema = createCategorySchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one field is required to update category",
    }
  );

