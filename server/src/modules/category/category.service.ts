
import WasteCategoryModel from "../../models/waste-category.model.js";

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

export const getAllCategories = async () => {
  try {
    const categories = await WasteCategoryModel.find().sort({
      createdAt: -1,
    });

    return categories;
  } catch (error) {
    throw error;
  }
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