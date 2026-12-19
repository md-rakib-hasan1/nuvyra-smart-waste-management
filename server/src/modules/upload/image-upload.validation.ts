import { z } from "zod";

const collectionRequestIdSchema = z
  .string()
  .regex(/^[\da-fA-F]{24}$/, "Must be a valid ID");

export const imageUploadPurposeSchema = z
  .object({
    purpose: z.enum([
      "category-image",
      "profile-image",
      "waste-image",
      "collection-proof",
    ]),
    requestId: collectionRequestIdSchema.optional(),
  })
  .strict()
  .superRefine(({ purpose, requestId }, context) => {
    if (purpose === "collection-proof" && requestId === undefined) {
      context.addIssue({
        code: "custom",
        path: ["requestId"],
        message: "Collection request ID is required for collection proof",
      });
    }

    if (purpose !== "collection-proof" && requestId !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["requestId"],
        message: "Collection request ID is only valid for collection proof",
      });
    }
  });

export type ImageUploadPurpose = z.infer<
  typeof imageUploadPurposeSchema
>["purpose"];
