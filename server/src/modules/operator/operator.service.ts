import { APIError } from "better-auth";
import { ObjectId, type Document } from "mongodb";
import { getAuth, getAuthDatabase } from "../../config/auth.js";
import type {
  CreateOperatorInput,
  UpdateOperatorInput,
} from "./operator.validation.js";

interface AuthUserDocument extends Document {
  _id: ObjectId;
  name: string;
  email: string;
  phoneNumber?: string | null;
  role?: string;
  isActive?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const operatorProjection = {
  name: 1,
  email: 1,
  phoneNumber: 1,
  role: 1,
  isActive: 1,
  createdAt: 1,
  updatedAt: 1,
} as const;

export class DuplicateOperatorEmailError extends Error {}
export class OperatorNotFoundError extends Error {}
export class CollectionRecordCheckUnavailableError extends Error {}

export const getAllOperators = async () => {
  const operators = await getAuthDatabase()
    .collection<AuthUserDocument>("user")
    .find({ role: "operator" }, { projection: operatorProjection })
    .sort({ createdAt: -1 })
    .toArray();

  return operators.map(
    ({ _id, name, email, phoneNumber, role, isActive, createdAt, updatedAt }) => ({
      id: _id.toHexString(),
      name,
      email,
      phoneNumber: phoneNumber ?? null,
      role,
      isActive: isActive ?? true,
      createdAt,
      updatedAt,
    })
  );
};

export const getOperatorById = async (id: string) => {
  const operator = await getAuthDatabase()
    .collection<AuthUserDocument>("user")
    .findOne(
      { _id: ObjectId.createFromHexString(id), role: "operator" },
      { projection: operatorProjection }
    );

  if (!operator) {
    return null;
  }

  return {
    id: operator._id.toHexString(),
    name: operator.name,
    email: operator.email,
    phoneNumber: operator.phoneNumber ?? null,
    role: operator.role,
    isActive: operator.isActive ?? true,
    createdAt: operator.createdAt,
    updatedAt: operator.updatedAt,
  };
};

export const updateOperator = async (
  id: string,
  data: UpdateOperatorInput
) => {
  const updates: Partial<Pick<AuthUserDocument, "name" | "phoneNumber">> = {};

  if (data.fullName !== undefined) {
    updates.name = data.fullName;
  }
  if (data.phoneNumber !== undefined) {
    updates.phoneNumber = data.phoneNumber;
  }

  const result = await getAuthDatabase()
    .collection<AuthUserDocument>("user")
    .updateOne(
      { _id: ObjectId.createFromHexString(id), role: "operator" },
      { $set: { ...updates, updatedAt: new Date() } }
    );

  if (result.matchedCount === 0) {
    return null;
  }

  return getOperatorById(id);
};

export const setOperatorActiveState = async (
  id: string,
  isActive: boolean
) => {
  const result = await getAuthDatabase()
    .collection<AuthUserDocument>("user")
    .updateOne(
      { _id: ObjectId.createFromHexString(id), role: "operator" },
      { $set: { isActive, updatedAt: new Date() } }
    );

  if (result.matchedCount === 0) {
    return null;
  }

  return getOperatorById(id);
};

export const deleteOperator = async (id: string): Promise<never> => {
  const operator = await getAuthDatabase()
    .collection<AuthUserDocument>("user")
    .findOne(
      { _id: ObjectId.createFromHexString(id), role: "operator" },
      { projection: { _id: 1 } }
    );

  if (!operator) {
    throw new OperatorNotFoundError();
  }

  throw new CollectionRecordCheckUnavailableError();
};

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
