import CollectionAreaModel from "../../models/collection-area.model.js";
import type {
  CreateCollectionAreaInput,
  UpdateCollectionAreaInput,
} from "./collection-area.validation.js";

export const createCollectionArea = async (
  data: CreateCollectionAreaInput
) => {
  return CollectionAreaModel.create({
    name: data.name,
    description: data.description ?? "",
  });
};

export const getAllCollectionAreas = async () => {
  return CollectionAreaModel.find().sort({ createdAt: -1 });
};

export const getCollectionAreaById = async (id: string) => {
  return CollectionAreaModel.findById(id);
};

export const updateCollectionArea = async (
  id: string,
  data: UpdateCollectionAreaInput
) => {
  return CollectionAreaModel.findByIdAndUpdate(id, data, {
    new: true,
    runValidators: true,
  });
};

export const setCollectionAreaActiveState = async (
  id: string,
  isActive: boolean
) => {
  return CollectionAreaModel.findByIdAndUpdate(
    id,
    { isActive },
    { new: true, runValidators: true }
  );
};
