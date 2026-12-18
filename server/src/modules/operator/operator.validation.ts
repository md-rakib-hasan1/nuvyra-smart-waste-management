import { z } from "zod";

export const createOperatorSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name cannot exceed 100 characters"),
    email: z
      .string()
      .trim()
      .email("Please provide a valid email address")
      .transform((email) => email.toLowerCase()),
    phoneNumber: z
      .string()
      .trim()
      .min(7, "Phone number must be at least 7 characters")
      .max(25, "Phone number cannot exceed 25 characters")
      .regex(
        /^\+?[0-9\s()-]+$/,
        "Please provide a valid phone number"
      )
      .refine(
        (phoneNumber) => {
          const digitCount = phoneNumber.replace(/\D/g, "").length;
          return digitCount >= 7 && digitCount <= 15;
        },
        "Phone number must contain between 7 and 15 digits"
      ),
    temporaryPassword: z
      .string()
      .min(8, "Temporary password must be at least 8 characters")
      .max(128, "Temporary password cannot exceed 128 characters"),
  })
  .strict();

export const operatorIdSchema = z.object({
  id: z.string().regex(/^[\da-fA-F]{24}$/, "Invalid operator ID"),
});

export const updateOperatorSchema = z
  .object({
    fullName: createOperatorSchema.shape.fullName.optional(),
    phoneNumber: createOperatorSchema.shape.phoneNumber.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one operator field is required",
  });

export type CreateOperatorInput = z.infer<typeof createOperatorSchema>;
export type UpdateOperatorInput = z.infer<typeof updateOperatorSchema>;
