
import CollectionRequestModel from "../../models/collection-request.model.js";
import WasteCategoryModel from "../../models/waste-category.model.js";
import type { CategoryListQuery } from "./category.validation.js";

interface CreateCategoryData {
  name: string;
  slug: string;
  description: string;
  pricePerKg: number;
  imageUrl?: string;
}

interface UpdateCategoryData {
  name?: string;
  slug?: string;
  description?: string;
  pricePerKg?: number;
  imageUrl?: string;
}

export const createCategory = async (data: CreateCategoryData) => {
  try {
    const category = await WasteCategoryModel.create(data);

    return category;
  } catch (error) {
    throw error;
  }
};

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAllCategories = async (query: CategoryListQuery) => {
  const filter: { isActive?: boolean; $or?: Array<{ name: RegExp } | { slug: RegExp }> } =
    {};

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }
  if (query.search !== undefined) {
    const search = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: search }, { slug: search }];
  }

  const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const skip = (query.page - 1) * query.limit;
  const [categories, total] = await Promise.all([
    WasteCategoryModel.find(filter)
      .sort({ [query.sortBy]: sortDirection, _id: sortDirection })
      .skip(skip)
      .limit(query.limit),
    WasteCategoryModel.countDocuments(filter),
  ]);

  return {
    categories,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
};

export const updateCategory = async (
  categoryId: string,
  data: UpdateCategoryData
) => {
  const category = await WasteCategoryModel.findByIdAndUpdate(
    categoryId,
    data,
    {
      new: true,
      runValidators: true,
    }
  );

  return category;
};


export const getCategoryById = async (categoryId: string) => {
  const category = await WasteCategoryModel.findById(categoryId);

  return category;
};


export const deactivateCategory = async (categoryId: string) => {
  const category = await WasteCategoryModel.findByIdAndUpdate(
    categoryId,
    {
      isActive: false,
    },
    {
      new: true,
      runValidators: true,
    }
  );

  return category;
};


export const getActiveCategories = async () => {
  const categories = await WasteCategoryModel.find({
    isActive: true,
  }).sort({
    createdAt: -1,
  });

  return categories;
};

export const activateCategory = async (categoryId: string) => {
  const category = await WasteCategoryModel.findByIdAndUpdate(
    categoryId,
    { isActive: true },
    { new: true, runValidators: true }
  );

  return category;
};

export const deleteOrDeactivateCategory = async (categoryId: string) => {
  const category = await WasteCategoryModel.findById(categoryId);
  if (!category) {
    return null;
  }

  const isReferenced = await CollectionRequestModel.exists({
    "wasteCategories.categoryId": category._id,
  });

  if (isReferenced) {
    const deactivatedCategory = await WasteCategoryModel.findByIdAndUpdate(
      category._id,
      { isActive: false },
      { new: true, runValidators: true }
    );

    return deactivatedCategory
      ? { action: "deactivated" as const, category: deactivatedCategory }
      : null;
  }

  const deletedCategory = await WasteCategoryModel.findByIdAndDelete(
    category._id
  );

  return deletedCategory
    ? { action: "deleted" as const, category: deletedCategory }
    : null;
};