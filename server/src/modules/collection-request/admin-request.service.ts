import { ObjectId, type Document } from "mongodb";
import { getAuthDatabase } from "../../config/auth.js";
import CollectionRequestModel from "../../models/collection-request.model.js";
import { notifyCollectionRequestEvent } from "../notification/notification.service.js";
import type { CollectionRequestListQuery } from "./admin-request.validation.js";

interface AuthOperatorDocument extends Document {
  _id: ObjectId;
  role?: string;
  isActive?: boolean;
}

export class CollectionRequestNotFoundError extends Error {}
export class InvalidCollectionRequestStateError extends Error {}
export class InvalidOperatorAssignmentError extends Error {}

export type ActiveOperatorResolver = (operatorId: string) => Promise<string>;

const REASSIGNABLE_STATUSES = ["APPROVED", "SCHEDULED"] as const;
const REJECTABLE_STATUSES = ["REQUESTED", "APPROVED", "SCHEDULED"] as const;

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getRequestForTransition = async (
  id: string,
  allowedStatuses: readonly string[]
) => {
  const request = await CollectionRequestModel.findById(id);

  if (!request) {
    throw new CollectionRequestNotFoundError();
  }

  if (!allowedStatuses.includes(request.status)) {
    throw new InvalidCollectionRequestStateError();
  }

  return request;
};

const getActiveOperatorId = async (operatorId: string): Promise<string> => {
  const operator = await getAuthDatabase()
    .collection<AuthOperatorDocument>("user")
    .findOne(
      {
        _id: ObjectId.createFromHexString(operatorId),
        role: "operator",
        isActive: { $ne: false },
      },
      { projection: { _id: 1 } }
    );

  if (!operator) {
    throw new InvalidOperatorAssignmentError();
  }

  return operator._id.toHexString();
};

export const getCollectionRequests = async (
  query: CollectionRequestListQuery
) => {
  const filter: {
    status?: string;
    paymentStatus?: string;
    $or?: Array<{ requestNumber: RegExp } | { customerName: RegExp }>;
  } = {};

  if (query.status !== undefined) {
    filter.status = query.status;
  }

  if (query.paymentStatus !== undefined) {
    filter.paymentStatus = query.paymentStatus;
  }

  if (query.search !== undefined) {
    const search = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ requestNumber: search }, { customerName: search }];
  }

  const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const skip = (query.page - 1) * query.limit;
  const [requests, total] = await Promise.all([
    CollectionRequestModel.find(filter)
      .sort({ [query.sortBy]: sortDirection, _id: sortDirection })
      .skip(skip)
      .limit(query.limit),
    CollectionRequestModel.countDocuments(filter),
  ]);

  return {
    requests,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
};

export const getCollectionRequestById = async (id: string) => {
  return CollectionRequestModel.findById(id);
};

export const approveCollectionRequest = async (
  id: string,
  operatorId: string,
  resolveActiveOperator: ActiveOperatorResolver = getActiveOperatorId
) => {
  const request = await getRequestForTransition(id, ["REQUESTED"]);
  const activeOperatorId = await resolveActiveOperator(operatorId);
  const updatedRequest = await CollectionRequestModel.findOneAndUpdate(
    { _id: request._id, status: "REQUESTED" },
    {
      $set: {
        status: "APPROVED",
        operatorId: activeOperatorId,
      },
    },
    { new: true, runValidators: true }
  );

  if (!updatedRequest) {
    throw new InvalidCollectionRequestStateError();
  }

  try {
    await resolveActiveOperator(activeOperatorId);
  } catch (error) {
    const restoredRequest = await CollectionRequestModel.findOneAndUpdate(
      {
        _id: updatedRequest._id,
        operatorId: activeOperatorId,
        status: "APPROVED",
      },
      {
        $set: { status: "REQUESTED" },
        $unset: { operatorId: "" },
      },
      { new: true, runValidators: true }
    );

    if (!restoredRequest) {
      throw new InvalidCollectionRequestStateError();
    }

    throw error;
  }

  await notifyCollectionRequestEvent("APPROVED", {
    requestId: updatedRequest._id.toString(),
    requestNumber: updatedRequest.requestNumber,
    customerId: updatedRequest.customerId,
    ...(updatedRequest.operatorId
      ? { operatorId: updatedRequest.operatorId }
      : {}),
  });

  return updatedRequest;
};

export const rejectCollectionRequest = async (
  id: string,
  reason: string
) => {
  const request = await getRequestForTransition(id, REJECTABLE_STATUSES);
  const updatedRequest = await CollectionRequestModel.findOneAndUpdate(
    { _id: request._id, status: { $in: REJECTABLE_STATUSES } },
    {
      $set: {
        status: "REJECTED",
        rejectionReason: reason,
      },
    },
    { new: true, runValidators: true }
  );

  if (!updatedRequest) {
    throw new InvalidCollectionRequestStateError();
  }

  await notifyCollectionRequestEvent("REJECTED", {
    requestId: updatedRequest._id.toString(),
    requestNumber: updatedRequest.requestNumber,
    customerId: updatedRequest.customerId,
  });

  return updatedRequest;
};

export const assignCollectionRequest = async (
  id: string,
  operatorId: string,
  resolveActiveOperator: ActiveOperatorResolver = getActiveOperatorId
) => {
  const request = await getRequestForTransition(id, REASSIGNABLE_STATUSES);
  const activeOperatorId = await resolveActiveOperator(operatorId);
  const updatedRequest = await CollectionRequestModel.findOneAndUpdate(
    { _id: request._id, status: { $in: REASSIGNABLE_STATUSES } },
    { $set: { operatorId: activeOperatorId } },
    { new: true, runValidators: true }
  );

  if (!updatedRequest) {
    throw new InvalidCollectionRequestStateError();
  }

  try {
    await resolveActiveOperator(activeOperatorId);
  } catch (error) {
    const restoreUpdate = request.operatorId
      ? { $set: { operatorId: request.operatorId } }
      : { $unset: { operatorId: "" } };
    const restoredRequest = await CollectionRequestModel.findOneAndUpdate(
      {
        _id: request._id,
        operatorId: activeOperatorId,
        status: { $in: REASSIGNABLE_STATUSES },
      },
      restoreUpdate,
      { new: true, runValidators: true }
    );

    if (!restoredRequest) {
      throw new InvalidCollectionRequestStateError();
    }

    throw error;
  }

  return updatedRequest;
};
