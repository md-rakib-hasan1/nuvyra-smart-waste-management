import { z } from "zod";

export const assignedCollectionRequestIdSchema = z.object({
  id: z.string().regex(/^[\da-fA-F]{24}$/, "Must be a valid ID"),
});
