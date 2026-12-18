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
    city: data.city,
    description: data.description ?? "",
  });
};

export const getAllCollectionAreas = async () => {
  return CollectionAreaModel.find().sort({ createdAt: -1 });
};

export const getActiveCollectionAreas = async () => {
  const areas = await CollectionAreaModel.find({ isActive: true })
    .select({ name: 1, city: 1 })
    .sort({ createdAt: -1 });

  return areas.map(({ _id, name, city }) => ({
    id: _id.toString(),
    name,
    city,
  }));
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
