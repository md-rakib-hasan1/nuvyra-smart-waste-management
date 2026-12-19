import { APIError } from "better-auth";
import { ObjectId, type Document } from "mongodb";
import { getAuth, getAuthDatabase } from "../../config/auth.js";
import CollectionRequestModel from "../../models/collection-request.model.js";
import type {
  CreateOperatorInput,
  OperatorDetailsQuery,
  OperatorListQuery,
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

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toOperatorSummary = (operator: AuthUserDocument) => ({
  id: operator._id.toHexString(),
  name: operator.name,
  email: operator.email,
  phoneNumber: operator.phoneNumber ?? null,
  role: operator.role,
  isActive: operator.isActive ?? true,
  createdAt: operator.createdAt,
  updatedAt: operator.updatedAt,
});

type OperatorSummary = ReturnType<typeof toOperatorSummary>;
type OperatorProfileResolver = (
  id: string
) => Promise<OperatorSummary | null>;

export const getAllOperators = async (query: OperatorListQuery) => {
  const filter: {
    role: string;
    isActive?: boolean | { $ne: boolean };
    $or?: Array<{ name: RegExp } | { email: RegExp } | { phoneNumber: RegExp }>;
  } = { role: "operator" };

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive ? { $ne: false } : false;
  }
  if (query.search !== undefined) {
    const search = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { name: search },
      { email: search },
      { phoneNumber: search },
    ];
  }

  const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const skip = (query.page - 1) * query.limit;
  const users = getAuthDatabase().collection<AuthUserDocument>("user");
  const [operators, total] = await Promise.all([
    users
      .find(filter, { projection: operatorProjection })
      .sort({ [query.sortBy]: sortDirection, _id: sortDirection })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    users.countDocuments(filter),
  ]);

  return {
    operators: operators.map(toOperatorSummary),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
};

const getOperatorProfileById = async (id: string) => {
  const operator = await getAuthDatabase()
    .collection<AuthUserDocument>("user")
    .findOne(
      { _id: ObjectId.createFromHexString(id), role: "operator" },
      { projection: operatorProjection }
    );

  if (!operator) {
    return null;
  }

  return toOperatorSummary(operator);
};

const assignedRequestWeightProjection = [
  {
    $project: {
      status: 1,
      collectedWeightKg: {
        $sum: {
          $map: {
            input: { $ifNull: ["$wasteCategories", []] },
            as: "category",
            in: { $ifNull: ["$$category.actualCollectedWeightKg", 0] },
          },
        },
      },
      recyclableWeightKg: {
        $sum: {
          $map: {
            input: { $ifNull: ["$wasteCategories", []] },
            as: "category",
            in: {
              $cond: [
                {
                  $eq: [
                    "$$category.recycling.processingStatus",
                    "PROCESSED",
                  ],
                },
                {
                  $ifNull: [
                    "$$category.recycling.recyclableWeightKg",
                    0,
                  ],
                },
                0,
              ],
            },
          },
        },
      },
      nonRecyclableWeightKg: {
        $sum: {
          $map: {
            input: { $ifNull: ["$wasteCategories", []] },
            as: "category",
            in: {
              $cond: [
                {
                  $eq: [
                    "$$category.recycling.processingStatus",
                    "PROCESSED",
                  ],
                },
                {
                  $ifNull: [
                    "$$category.recycling.nonRecyclableWeightKg",
                    0,
                  ],
                },
                0,
              ],
            },
          },
        },
      },
      hasCollectionDate: {
        $eq: [{ $type: "$collectionDate" }, "date"],
      },
    },
  },
  {
    $group: {
      _id: null,
      totalAssignedRequests: { $sum: 1 },
      scheduledPickups: {
        $sum: { $cond: [{ $eq: ["$status", "SCHEDULED"] }, 1, 0] },
      },
      collectedRequests: {
        $sum: { $cond: ["$hasCollectionDate", 1, 0] },
      },
      completedRequests: {
        $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] },
      },
      collectedWeightKg: { $sum: "$collectedWeightKg" },
      recyclableWeightKg: { $sum: "$recyclableWeightKg" },
      nonRecyclableWeightKg: { $sum: "$nonRecyclableWeightKg" },
    },
  },
];

const assignedRequestListProjection = [
  {
    $project: {
      _id: 0,
      id: { $toString: "$_id" },
      requestNumber: 1,
      status: 1,
      city: "$collectionAreaCity",
      createdAt: 1,
      preferredPickupDate: 1,
      confirmedPickupDate: 1,
      collectionDate: 1,
      estimatedWasteKg: {
        $sum: {
          $map: {
            input: { $ifNull: ["$wasteCategories", []] },
            as: "category",
            in: { $ifNull: ["$$category.estimatedWeightKg", 0] },
          },
        },
      },
      collectedWeightKg: {
        $sum: {
          $map: {
            input: { $ifNull: ["$wasteCategories", []] },
            as: "category",
            in: { $ifNull: ["$$category.actualCollectedWeightKg", 0] },
          },
        },
      },
      recyclableWeightKg: {
        $sum: {
          $map: {
            input: { $ifNull: ["$wasteCategories", []] },
            as: "category",
            in: {
              $cond: [
                {
                  $eq: [
                    "$$category.recycling.processingStatus",
                    "PROCESSED",
                  ],
                },
                {
                  $ifNull: [
                    "$$category.recycling.recyclableWeightKg",
                    0,
                  ],
                },
                0,
              ],
            },
          },
        },
      },
    },
  },
];

export const getOperatorById = async (
  id: string,
  query: OperatorDetailsQuery,
  resolveOperatorProfile: OperatorProfileResolver = getOperatorProfileById
) => {
  const operator = await resolveOperatorProfile(id);
  if (!operator) {
    return null;
  }

  const filter = { operatorId: id };
  const assignedRequestFilter: {
    operatorId: string;
    status?: string;
    requestNumber?: RegExp;
  } = { operatorId: id };

  if (query.status !== undefined) {
    assignedRequestFilter.status = query.status;
  }
  if (query.search !== undefined) {
    assignedRequestFilter.requestNumber = new RegExp(
      escapeRegex(query.search),
      "i"
    );
  }

  const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const skip = (query.page - 1) * query.limit;
  const [statisticsRows, assignedRequests, totalRequests] =
    await Promise.all([
      CollectionRequestModel.aggregate([
        { $match: filter },
        ...assignedRequestWeightProjection,
      ]),
      CollectionRequestModel.aggregate([
        { $match: assignedRequestFilter },
        ...assignedRequestListProjection,
        { $sort: { [query.sortBy]: sortDirection, id: sortDirection } },
        { $skip: skip },
        { $limit: query.limit },
      ]),
      CollectionRequestModel.countDocuments(assignedRequestFilter),
    ]);

  const statistics = statisticsRows[0] ?? {
    totalAssignedRequests: 0,
    scheduledPickups: 0,
    collectedRequests: 0,
    completedRequests: 0,
    collectedWeightKg: 0,
    recyclableWeightKg: 0,
    nonRecyclableWeightKg: 0,
  };

  return {
    ...operator,
    statistics,
    assignedRequests,
    pagination: {
      page: query.page,
      limit: query.limit,
      total: totalRequests,
      totalPages: Math.ceil(totalRequests / query.limit),
    },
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

  return getOperatorProfileById(id);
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

  return getOperatorProfileById(id);
};

export const deleteOperator = async (
  id: string,
  resolveDatabase: typeof getAuthDatabase = getAuthDatabase
): Promise<
  | { action: "deleted" }
  | { action: "deactivated"; operator: OperatorSummary }
> => {
  const users = resolveDatabase().collection<AuthUserDocument>("user");
  const operatorId = ObjectId.createFromHexString(id);
  const operator = await users.findOne(
    { _id: operatorId, role: "operator" },
    { projection: operatorProjection }
  );

  if (!operator) {
    throw new OperatorNotFoundError();
  }

  const updatedAt = new Date();
  const deactivation = await users.updateOne(
    { _id: operatorId, role: "operator" },
    { $set: { isActive: false, updatedAt } }
  );
  if (deactivation.matchedCount !== 1) {
    throw new OperatorNotFoundError();
  }

  const assignedRequestCount = await CollectionRequestModel.countDocuments({
    operatorId: id,
  });

  if (assignedRequestCount > 0) {
    return {
      action: "deactivated",
      operator: { ...toOperatorSummary(operator), isActive: false, updatedAt },
    };
  }

  const deletion = await users.deleteOne({
    _id: operatorId,
    role: "operator",
    isActive: false,
  });
  if (deletion.deletedCount !== 1) {
    throw new Error("Unable to permanently delete the unused Operator");
  }

  return { action: "deleted" };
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
