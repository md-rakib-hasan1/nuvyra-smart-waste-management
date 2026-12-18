import CollectionRequestModel from "../../models/collection-request.model.js";

const assignedRequestProjection = {
  requestNumber: 1,
  customerName: 1,
  "wasteCategories.categoryId": 1,
  "wasteCategories.estimatedWeightKg": 1,
  "wasteCategories.description": 1,
  "wasteCategories.imageReference": 1,
  collectionAreaId: 1,
  collectionAreaCity: 1,
  pickupAddress: 1,
  preferredPickupDate: 1,
  preferredTimeSlot: 1,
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
