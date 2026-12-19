import { z } from "zod";

export const recyclingAssistantQuestionSchema = z
  .object({
    question: z.string().trim().min(3).max(2000),
  })
  .strict();

export type RecyclingAssistantQuestion = z.infer<
  typeof recyclingAssistantQuestionSchema
>;
