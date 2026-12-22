import CollectionRequestModel from "../../models/collection-request.model.js";
import { notifyCollectionRequestEvent } from "../notification/notification.service.js";
import type {
  AssignedCollectionRequestListQuery,
  CollectAssignedCollectionRequestInput,
  RecordAssignedCollectionRecyclingInput,
  ScheduleAssignedCollectionRequestInput,
} from "./operator-request.validation.js";

const assignedRequestProjection = {
  requestNumber: 1,
  customerName: 1,
  "wasteCategories.categoryId": 1,
  "wasteCategories.estimatedWeightKg": 1,
  "wasteCategories.actualCollectedWeightKg": 1,
  "wasteCategories.description": 1,
  "wasteCategories.imageReference": 1,
  collectionAreaId: 1,
  collectionAreaCity: 1,
  pickupAddress: 1,
  preferredPickupDate: 1,
  preferredTimeSlot: 1,
  confirmedPickupDate: 1,
  confirmedPickupTimeSlot: 1,
  collectionProofImageReference: 1,
  collectionNotes: 1,
  collectionDate: 1,
  finalCollectionFee: 1,
  additionalInstructions: 1,
  status: 1,
} as const;

const assignedRequestDetailProjection = {
  ...assignedRequestProjection,
  "wasteCategories.recycling": 1,
} as const;

const assignedRequestPopulate = [
  { path: "wasteCategories.categoryId", select: "name" },
  { path: "collectionAreaId", select: "name" },
];

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAssignedCollectionRequests = async (
  operatorId: string,
  query: AssignedCollectionRequestListQuery
) => {
  const filter: { operatorId: string; status?: string; requestNumber?: RegExp } =
    { operatorId };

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
      .select(assignedRequestProjection)
      .populate(assignedRequestPopulate)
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

export const getAssignedCollectionRequestById = (
  requestId: string,
  operatorId: string
) =>
  CollectionRequestModel.findOne({
    _id: requestId,
    operatorId,
  })
    .select(assignedRequestDetailProjection)
    .populate(assignedRequestPopulate);

export class AssignedCollectionRequestNotFoundError extends Error {}
export class AssignedCollectionRequestStateError extends Error {}
export class InvalidCollectionCategorySelectionError extends Error {}
export class InvalidCollectedRequestFeeDataError extends Error {}
export class InvalidRecyclingCategorySelectionError extends Error {}
export class InvalidRecyclingWeightDataError extends Error {}
export class RecyclingRecordAlreadyExistsError extends Error {}
export class RecyclingRecordNotFoundError extends Error {}

const getOwnedAssignedRequest = async (
  requestId: string,
  operatorId: string
) => {
  const request = await CollectionRequestModel.findOne({
    _id: requestId,
    operatorId,
  });

  if (!request) {
    throw new AssignedCollectionRequestNotFoundError();
  }

  return request;
};

const toUtcDate = (date: string): Date =>
  new Date(`${date}T00:00:00.000Z`);

const toDecimalParts = (value: number): { units: bigint; scale: number } => {
  const [coefficient, exponentText] = value.toString().toLowerCase().split("e");
  const [whole, fraction = ""] = (coefficient ?? "0").split(".");
  let units = BigInt(`${whole}${fraction}`);
  let scale = fraction.length - Number(exponentText ?? 0);

  if (scale < 0) {
    units *= 10n ** BigInt(-scale);
    scale = 0;
  }

  return { units, scale };
};

const weightsReconcile = (
  recyclableWeightKg: number,
  nonRecyclableWeightKg: number,
  actualCollectedWeightKg: number
): boolean => {
  const weights: [
    { units: bigint; scale: number },
    { units: bigint; scale: number },
    { units: bigint; scale: number },
  ] = [
    toDecimalParts(recyclableWeightKg),
    toDecimalParts(nonRecyclableWeightKg),
    toDecimalParts(actualCollectedWeightKg),
  ];
  const scale = Math.max(...weights.map(({ scale: decimalScale }) => decimalScale));
  const multiplier = (decimalScale: number): bigint =>
    10n ** BigInt(scale - decimalScale);

  return (
    weights[0].units * multiplier(weights[0].scale) +
      weights[1].units * multiplier(weights[1].scale) ===
    weights[2].units * multiplier(weights[2].scale)
  );
};

export const scheduleAssignedCollectionRequest = async (
  requestId: string,
  operatorId: string,
  data: ScheduleAssignedCollectionRequestInput
) => {
  const request = await getOwnedAssignedRequest(requestId, operatorId);

  if (request.status !== "APPROVED") {
    throw new AssignedCollectionRequestStateError();
  }

  const updatedRequest = await CollectionRequestModel.findOneAndUpdate(
    { _id: request._id, operatorId, status: "APPROVED" },
    {
      $set: {
        confirmedPickupDate: toUtcDate(data.confirmedPickupDate),
        confirmedPickupTimeSlot: data.confirmedPickupTimeSlot,
        status: "SCHEDULED",
      },
    },
    { new: true, runValidators: true }
  )
    .select(assignedRequestProjection)
    .populate(assignedRequestPopulate);

  if (!updatedRequest) {
    throw new AssignedCollectionRequestStateError();
  }

  await notifyCollectionRequestEvent("PICKUP_SCHEDULED", {
    requestId: request._id.toString(),
    requestNumber: request.requestNumber,
    customerId: request.customerId,
    operatorId,
  });

  return updatedRequest;
};

export const collectAssignedCollectionRequest = async (
  requestId: string,
  operatorId: string,
  data: CollectAssignedCollectionRequestInput
) => {
  const request = await getOwnedAssignedRequest(requestId, operatorId);

  if (request.status !== "SCHEDULED") {
    throw new AssignedCollectionRequestStateError();
  }

  const expectedCategoryIds = request.wasteCategories.map(({ categoryId }) =>
    categoryId.toString().toLowerCase()
  );
  const submittedCategoryIds = data.wasteCategories.map(({ categoryId }) =>
    categoryId.toLowerCase()
  );
  const expectedCategoryIdSet = new Set(expectedCategoryIds);
  const submittedCategoryIdSet = new Set(submittedCategoryIds);

  if (
    expectedCategoryIdSet.size !== expectedCategoryIds.length ||
    submittedCategoryIdSet.size !== submittedCategoryIds.length ||
    expectedCategoryIdSet.size !== submittedCategoryIdSet.size ||
    expectedCategoryIds.some(
      (categoryId) => !submittedCategoryIdSet.has(categoryId)
    )
  ) {
    throw new InvalidCollectionCategorySelectionError();
  }

  const submittedWeights = new Map(
    data.wasteCategories.map(({ categoryId, actualCollectedWeightKg }) => [
      categoryId.toLowerCase(),
      actualCollectedWeightKg,
    ])
  );
  const categoryWeightUpdates: Record<string, number> = {};

  request.wasteCategories.forEach(({ categoryId }, index) => {
    const actualWeight = submittedWeights.get(categoryId.toString().toLowerCase());

    if (actualWeight === undefined) {
      throw new InvalidCollectionCategorySelectionError();
    }

    categoryWeightUpdates[
      `wasteCategories.${index}.actualCollectedWeightKg`
    ] = actualWeight;
  });

  const updatedRequest = await CollectionRequestModel.findOneAndUpdate(
    { _id: request._id, operatorId, status: "SCHEDULED" },
    {
      $set: {
        ...categoryWeightUpdates,
        collectionDate: toUtcDate(data.collectionDate),
        ...(data.collectionProofImageReference !== undefined
          ? {
              collectionProofImageReference:
                data.collectionProofImageReference,
            }
          : {}),
        ...(data.collectionNotes !== undefined
          ? { collectionNotes: data.collectionNotes }
          : {}),
        status: "COLLECTED",
      },
    },
    { new: true, runValidators: true }
  )
    .select(assignedRequestProjection)
    .populate(assignedRequestPopulate);

  if (!updatedRequest) {
    throw new AssignedCollectionRequestStateError();
  }

  await notifyCollectionRequestEvent("WASTE_COLLECTED", {
    requestId: request._id.toString(),
    requestNumber: request.requestNumber,
    customerId: request.customerId,
    operatorId,
  });

  return updatedRequest;
};

export const recordAssignedCollectionRecycling = async (
  requestId: string,
  operatorId: string,
  data: RecordAssignedCollectionRecyclingInput
) => {
  const request = await getOwnedAssignedRequest(requestId, operatorId);

  if (request.status !== "PAID") {
    throw new AssignedCollectionRequestStateError();
  }

  const expectedCategoryIds = request.wasteCategories.map(({ categoryId }) =>
    categoryId.toString().toLowerCase()
  );
  const submittedCategoryIds = data.wasteCategories.map(({ categoryId }) =>
    categoryId.toLowerCase()
  );
  const expectedCategoryIdSet = new Set(expectedCategoryIds);
  const submittedCategoryIdSet = new Set(submittedCategoryIds);

  if (
    expectedCategoryIdSet.size !== expectedCategoryIds.length ||
    submittedCategoryIdSet.size !== submittedCategoryIds.length ||
    expectedCategoryIdSet.size !== submittedCategoryIdSet.size ||
    expectedCategoryIds.some(
      (categoryId) => !submittedCategoryIdSet.has(categoryId)
    )
  ) {
    throw new InvalidRecyclingCategorySelectionError();
  }

  if (request.wasteCategories.some(({ recycling }) => recycling !== undefined)) {
    throw new RecyclingRecordAlreadyExistsError();
  }

  const submittedRecords = new Map(
    data.wasteCategories.map((item) => [item.categoryId.toLowerCase(), item])
  );
  const pendingRecyclingUpdates: Record<
    string,
    {
      recyclableWeightKg: number;
      nonRecyclableWeightKg: number;
      processingNotes?: string;
      processingStatus: "PENDING";
    }
  > = {};
  const actualWeightsUnchanged: Array<Record<string, number>> = [];

  request.wasteCategories.forEach((category, index) => {
    const recycling = submittedRecords.get(
      category.categoryId.toString().toLowerCase()
    );
    const actualWeight = category.actualCollectedWeightKg;

    if (
      !recycling ||
      typeof actualWeight !== "number" ||
      !Number.isFinite(actualWeight) ||
      actualWeight < 0 ||
      !weightsReconcile(
        recycling.recyclableWeightKg,
        recycling.nonRecyclableWeightKg,
        actualWeight
      )
    ) {
      throw new InvalidRecyclingWeightDataError();
    }

    actualWeightsUnchanged.push({
      [`wasteCategories.${index}.actualCollectedWeightKg`]: actualWeight,
    });
    pendingRecyclingUpdates[`wasteCategories.${index}.recycling`] = {
      recyclableWeightKg: recycling.recyclableWeightKg,
      nonRecyclableWeightKg: recycling.nonRecyclableWeightKg,
      ...(recycling.processingNotes !== undefined
        ? { processingNotes: recycling.processingNotes }
        : {}),
      processingStatus: "PENDING",
    };
  });

  const noExistingRecyclingRecords = request.wasteCategories.map(
    (_category, index) => ({
      [`wasteCategories.${index}.recycling`]: { $exists: false },
    })
  );
  const pendingRequest = await CollectionRequestModel.findOneAndUpdate(
    {
      _id: request._id,
      operatorId,
      status: "PAID",
      $and: [...noExistingRecyclingRecords, ...actualWeightsUnchanged],
    },
    { $set: pendingRecyclingUpdates },
    { new: true, runValidators: true }
  );

  if (!pendingRequest) {
    throw new AssignedCollectionRequestStateError();
  }

  return pendingRequest;
};

export const processAssignedCollectionRecyclingCategory = async (
  requestId: string,
  operatorId: string,
  categoryId: string
) => {
  const request = await getOwnedAssignedRequest(requestId, operatorId);

  if (request.status !== "PAID") {
    throw new AssignedCollectionRequestStateError();
  }

  const categoryIndex = request.wasteCategories.findIndex(
    ({ categoryId: selectedCategoryId }) =>
      selectedCategoryId.toString().toLowerCase() === categoryId.toLowerCase()
  );

  const category = request.wasteCategories[categoryIndex];

  if (categoryIndex === -1 || !category) {
    throw new InvalidRecyclingCategorySelectionError();
  }

  const recyclingRecord = category.recycling;

  if (!recyclingRecord) {
    throw new RecyclingRecordNotFoundError();
  }

  if (recyclingRecord.processingStatus === "PROCESSED") {
    throw new RecyclingRecordAlreadyExistsError();
  }

  const updatedRequest = await CollectionRequestModel.findOneAndUpdate(
    {
      _id: request._id,
      operatorId,
      status: "PAID",
      [`wasteCategories.${categoryIndex}.recycling.processingStatus`]:
        "PENDING",
    },
    {
      $set: {
        [`wasteCategories.${categoryIndex}.recycling.processingStatus`]:
          "PROCESSED",
      },
    },
    { new: true, runValidators: true }
  );

  if (!updatedRequest) {
    throw new AssignedCollectionRequestStateError();
  }

  return updatedRequest;
};

export const completeAssignedCollectionRequest = async (
  requestId: string,
  operatorId: string
) => {
  const request = await getOwnedAssignedRequest(requestId, operatorId);

  if (
    request.status !== "PAID" ||
    request.wasteCategories.length === 0 ||
    request.wasteCategories.some(
      ({ recycling }) => recycling?.processingStatus !== "PROCESSED"
    )
  ) {
    throw new AssignedCollectionRequestStateError();
  }

  const allCategoriesProcessed = request.wasteCategories.map(
    (_category, index) => ({
      [`wasteCategories.${index}.recycling.processingStatus`]: "PROCESSED",
    })
  );
  const updatedRequest = await CollectionRequestModel.findOneAndUpdate(
    {
      _id: request._id,
      operatorId,
      status: "PAID",
      $and: allCategoriesProcessed,
    },
    { $set: { status: "COMPLETED" } },
    { new: true, runValidators: true }
  )
    .select(assignedRequestProjection)
    .populate(assignedRequestPopulate);

  if (!updatedRequest) {
    throw new AssignedCollectionRequestStateError();
  }

  await notifyCollectionRequestEvent("REQUEST_COMPLETED", {
    requestId: request._id.toString(),
    requestNumber: request.requestNumber,
    customerId: request.customerId,
    operatorId,
  });

  return updatedRequest;
};

export const calculateAndSaveFinalCollectionFee = async (
  requestId: string,
  operatorId: string
) => {
  const request = await getOwnedAssignedRequest(requestId, operatorId);

  if (request.status !== "COLLECTED") {
    throw new AssignedCollectionRequestStateError();
  }

  if (request.wasteCategories.length === 0) {
    throw new InvalidCollectedRequestFeeDataError();
  }

  const total = request.wasteCategories.reduce((sum, category) => {
    const { actualCollectedWeightKg, pricePerKgSnapshot } = category;

    if (
      typeof actualCollectedWeightKg !== "number" ||
      !Number.isFinite(actualCollectedWeightKg) ||
      actualCollectedWeightKg < 0 ||
      !Number.isFinite(pricePerKgSnapshot) ||
      pricePerKgSnapshot < 0
    ) {
      throw new InvalidCollectedRequestFeeDataError();
    }

    return sum + actualCollectedWeightKg * pricePerKgSnapshot;
  }, 0);

  if (!Number.isFinite(total)) {
    throw new InvalidCollectedRequestFeeDataError();
  }

  const finalCollectionFee =
    Math.round((total + Number.EPSILON) * 100) / 100;

  if (!Number.isFinite(finalCollectionFee)) {
    throw new InvalidCollectedRequestFeeDataError();
  }

  const updatedRequest = await CollectionRequestModel.findOneAndUpdate(
    {
      _id: request._id,
      operatorId,
      status: "COLLECTED",
      finalCollectionFee: { $exists: false },
    },
    {
      $set: {
        finalCollectionFee,
        status: "AWAITING_PAYMENT",
      },
    },
    { new: true, runValidators: true }
  )
    .select(assignedRequestProjection)
    .populate(assignedRequestPopulate);

  if (!updatedRequest) {
    throw new AssignedCollectionRequestStateError();
  }

  return updatedRequest;
};
