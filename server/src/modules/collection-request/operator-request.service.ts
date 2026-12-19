import CollectionRequestModel from "../../models/collection-request.model.js";
import type {
  CollectAssignedCollectionRequestInput,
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

const assignedRequestPopulate = [
  { path: "wasteCategories.categoryId", select: "name" },
  { path: "collectionAreaId", select: "name" },
];

export const getAssignedCollectionRequests = (operatorId: string) =>
  CollectionRequestModel.find({ operatorId })
    .select(assignedRequestProjection)
    .populate(assignedRequestPopulate)
    .sort({ createdAt: -1 });

export const getAssignedCollectionRequestById = (
  requestId: string,
  operatorId: string
) =>
  CollectionRequestModel.findOne({
    _id: requestId,
    operatorId,
  })
    .select(assignedRequestProjection)
    .populate(assignedRequestPopulate);

export class AssignedCollectionRequestNotFoundError extends Error {}
export class AssignedCollectionRequestStateError extends Error {}
export class InvalidCollectionCategorySelectionError extends Error {}
export class InvalidCollectedRequestFeeDataError extends Error {}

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
