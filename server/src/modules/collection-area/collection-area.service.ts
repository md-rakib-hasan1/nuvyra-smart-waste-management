import CollectionAreaModel from "../../models/collection-area.model.js";
import CollectionRequestModel from "../../models/collection-request.model.js";
import type {
  CollectionAreaListQuery,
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

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAllCollectionAreas = async (query: CollectionAreaListQuery) => {
  const filter: {
    isActive?: boolean;
    $or?: Array<{ name: RegExp } | { city: RegExp }>;
  } = {};

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }
  if (query.search !== undefined) {
    const search = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: search }, { city: search }];
  }

  const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const skip = (query.page - 1) * query.limit;
  const [areas, total] = await Promise.all([
    CollectionAreaModel.find(filter)
      .sort({ [query.sortBy]: sortDirection, _id: sortDirection })
      .skip(skip)
      .limit(query.limit),
    CollectionAreaModel.countDocuments(filter),
  ]);

  return {
    areas,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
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

export const deleteOrDeactivateCollectionArea = async (id: string) => {
  const area = await CollectionAreaModel.findById(id);
  if (!area) {
    return null;
  }

  const isReferenced = await CollectionRequestModel.exists({
    collectionAreaId: area._id,
  });

  if (isReferenced) {
    const deactivatedArea = await CollectionAreaModel.findByIdAndUpdate(
      area._id,
      { isActive: false },
      { new: true, runValidators: true }
    );

    return deactivatedArea
      ? { action: "deactivated" as const, area: deactivatedArea }
      : null;
  }

  const deletedArea = await CollectionAreaModel.findByIdAndDelete(area._id);

  return deletedArea
    ? { action: "deleted" as const, area: deletedArea }
    : null;
};
