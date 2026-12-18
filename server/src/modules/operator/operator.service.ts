import { APIError } from "better-auth";
import type { Document } from "mongodb";
import { getAuth, getAuthDatabase } from "../../config/auth.js";
import type { CreateOperatorInput } from "./operator.validation.js";

interface AuthUserDocument extends Document {
  email: string;
  role?: string;
}

export class DuplicateOperatorEmailError extends Error {}

export const createOperator = async (data: CreateOperatorInput) => {
  const users = getAuthDatabase().collection<AuthUserDocument>("user");

  if (await users.findOne({ email: data.email }, { projection: { _id: 1 } })) {
    throw new DuplicateOperatorEmailError();
  }

  let result: Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["signUpEmail"]>>;

  try {
    result = await getAuth().api.signUpEmail({
      body: {
        name: data.fullName,
        email: data.email,
        password: data.temporaryPassword,
      },
    });
  } catch (error) {
    if (
      error instanceof APIError &&
      error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
    ) {
      throw new DuplicateOperatorEmailError();
    }

    throw error;
  }

  const createdUser = await users.findOne(
    { email: data.email },
    { projection: { _id: 1, role: 1 } }
  );

  if (!createdUser || createdUser._id.toString() !== result.user.id) {
    throw new Error("Unable to verify that signup created a new user");
  }

  const updateResult = await users.updateOne(
    { _id: createdUser._id, email: data.email, role: "customer" },
    {
      $set: {
        role: "operator",
        phoneNumber: data.phoneNumber,
      },
    }
  );

  if (updateResult.modifiedCount !== 1) {
    throw new Error("Unable to assign the operator role");
  }

  return {
    id: result.user.id,
    name: data.fullName,
    email: data.email,
    phoneNumber: data.phoneNumber,
    role: "operator" as const,
  };
};
