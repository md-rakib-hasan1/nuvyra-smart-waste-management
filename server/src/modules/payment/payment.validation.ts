import { z } from "zod";

const requestIdSchema = z
  .string()
  .regex(/^[\da-fA-F]{24}$/, "Must be a valid collection request ID");

export const paymentRequestParamsSchema = z.object({
  requestId: requestIdSchema,
});

export const startCheckoutBodySchema = z.object({}).strict().optional();
