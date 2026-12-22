import { z } from "zod";

const requestIdSchema = z
  .string()
  .regex(/^[\da-fA-F]{24}$/, "Must be a valid collection request ID");
const transactionIdSchema = z
  .string()
  .regex(/^[\da-fA-F]{24}$/, "Must be a valid payment transaction ID");

export const paymentRequestParamsSchema = z.object({
  requestId: requestIdSchema,
});

export const paymentTransactionParamsSchema = z.object({
  transactionId: transactionIdSchema,
});

export const customerPaymentHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type CustomerPaymentHistoryQuery = z.infer<
  typeof customerPaymentHistoryQuerySchema
>;

export const startCheckoutBodySchema = z.object({}).strict().optional();
