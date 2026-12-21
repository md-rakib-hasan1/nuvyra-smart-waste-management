import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import CollectionAreaModel from "../../models/collection-area.model.js";
import CollectionRequestModel from "../../models/collection-request.model.js";
import WasteCategoryModel from "../../models/waste-category.model.js";
import { notifyAdminsOfNewCollectionRequest } from "../notification/notification.service.js";
import type {
  CreateCollectionRequestInput,
  CustomerCollectionRequestListQuery,
} from "./collection-request.validation.js";

export interface AuthenticatedCustomer {
  id: string;
  name: string;
  email: string;
}

export class InvalidCollectionRequestReferenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidCollectionRequestReferenceError";
  }
}

export const calculateEstimatedCollectionFee = (
  categories: ReadonlyArray<{
    estimatedWeightKg: number;
    pricePerKgSnapshot: number;
  }>
): number => {
  const total = categories.reduce(
    (sum, category) =>
      sum + category.estimatedWeightKg * category.pricePerKgSnapshot,
    0
  );

  return Math.round((total + Number.EPSILON) * 100) / 100;
};

export const createCollectionRequest = async (
  customer: AuthenticatedCustomer,
  data: CreateCollectionRequestInput
) => {
  const categoryIds = data.wasteCategories.map(
    ({ categoryId }) => new Types.ObjectId(categoryId)
  );

  const [categories, area] = await Promise.all([
    WasteCategoryModel.find({
      _id: { $in: categoryIds },
      isActive: true,
    }),
    CollectionAreaModel.findOne({
      _id: new Types.ObjectId(data.collectionAreaId),
      isActive: true,
    }),
  ]);

  if (
    !area ||
    !area.isActive ||
    typeof area.city !== "string" ||
    !area.city.trim()
  ) {
    throw new InvalidCollectionRequestReferenceError(
      "Selected collection area is invalid, inactive, or incomplete"
    );
  }

  const categoriesById = new Map(
    categories.map((category) => [category._id.toString(), category])
  );

  const requestCategories = data.wasteCategories.map((item) => {
    const category = categoriesById.get(
      new Types.ObjectId(item.categoryId).toString()
    );

    if (
      !category?.isActive ||
      !Number.isFinite(category.pricePerKg) ||
      category.pricePerKg < 0
    ) {
      throw new InvalidCollectionRequestReferenceError(
        "One or more selected waste categories are invalid or inactive"
      );
    }

    return {
      categoryId: category._id,
      estimatedWeightKg: item.estimatedWeightKg,
      ...(item.description !== undefined
        ? { description: item.description }
        : {}),
      ...(item.imageReference !== undefined
        ? { imageReference: item.imageReference }
        : {}),
      pricePerKgSnapshot: category.pricePerKg,
    };
  });

  const collectionRequest = await CollectionRequestModel.create({
    requestNumber: `NUV-${randomUUID().toUpperCase()}`,
    customerId: customer.id,
    customerName: customer.name,
    customerEmail: customer.email,
    wasteCategories: requestCategories,
    collectionAreaId: area._id,
    collectionAreaCity: area.city,
    pickupAddress: data.pickupAddress,
    preferredPickupDate: new Date(`${data.preferredPickupDate}T00:00:00.000Z`),
    preferredTimeSlot: data.preferredTimeSlot,
    ...(data.additionalInstructions !== undefined
      ? { additionalInstructions: data.additionalInstructions }
      : {}),
    estimatedCollectionFee:
      calculateEstimatedCollectionFee(requestCategories),
    status: "REQUESTED",
    paymentStatus: "UNPAID",
  });

  await notifyAdminsOfNewCollectionRequest({
    requestId: collectionRequest._id.toString(),
    requestNumber: collectionRequest.requestNumber,
  });

  return collectionRequest;
};

export const getCustomerCollectionRequestById = (
  requestId: string,
  customerId: string
) =>
  CollectionRequestModel.findOne({
    _id: requestId,
    customerId,
  })
    .select({
      requestNumber: 1,
      wasteCategories: 1,
      collectionAreaId: 1,
      collectionAreaCity: 1,
      pickupAddress: 1,
      preferredPickupDate: 1,
      preferredTimeSlot: 1,
      additionalInstructions: 1,
      confirmedPickupDate: 1,
      confirmedPickupTimeSlot: 1,
      collectionProofImageReference: 1,
      collectionNotes: 1,
      collectionDate: 1,
      estimatedCollectionFee: 1,
      finalCollectionFee: 1,
      status: 1,
      paymentStatus: 1,
      createdAt: 1,
      updatedAt: 1,
    })
    .populate([
      { path: "wasteCategories.categoryId", select: "name" },
      { path: "collectionAreaId", select: "name city" },
    ]);

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Fields the customer list UI needs (mirrors the operator list style). */
const customerRequestProjection = {
  requestNumber: 1,
  "wasteCategories.categoryId": 1,
  "wasteCategories.estimatedWeightKg": 1,
  preferredPickupDate: 1,
  estimatedCollectionFee: 1,
  status: 1,
  paymentStatus: 1,
  createdAt: 1,
} as const;

const customerRequestPopulate = [
  { path: "wasteCategories.categoryId", select: "name" },
];

/**
 * Lists only the authenticated customer's own collection requests.
 * `customerId` always comes from the session (never from the query string),
 * so one customer can never see another customer's requests.
 */
export const getCustomerCollectionRequests = async (
  customerId: string,
  query: CustomerCollectionRequestListQuery
) => {
  const filter: {
    customerId: string;
    status?: string;
    requestNumber?: RegExp;
  } = { customerId };

  if (query.status !== undefined) {
    filter.status = query.status;
  }
  if (query.search !== undefined) {
    filter.requestNumber = new RegExp(escapeRegex(query.search), "i");
  }

  const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const skip = (query.page - 1) * query.limit;
  const [requests, total] = await Promise.all([
    CollectionRequestModel.find(filter)
      .select(customerRequestProjection)
      .populate(customerRequestPopulate)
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
