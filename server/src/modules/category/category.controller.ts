import type { Request, Response } from "express";
import { categoryIdSchema } from "./category.validation.js";
import {
  createCategory,
  getAllCategories,
  updateCategory,
  getCategoryById,
  deactivateCategory,
  activateCategory,
  getActiveCategories,
} from "./category.service.js";

export const createCategoryController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const category = await createCategory(req.body);

    res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: category,
    });
  } catch (error) {
    console.error("Create category error:", error);

    const mongoError = error as {
      code?: number;
      keyValue?: Record<string, unknown>;
    };


    if (mongoError.code === 11000) {
      const duplicateField = Object.keys(
        mongoError.keyValue ?? {}
      )[0];

      res.status(409).json({
        success: false,
        message: `Category ${duplicateField ?? "field"} already exists`,
      });

      return;
    }

    res.status(500).json({
      success: false,
      message: "Failed to create category",
    });
  }
};

export const getAllCategoriesController = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const categories = await getAllCategories();

    res.status(200).json({
      success: true,
      message: "Categories retrieved successfully",
      data: categories,
    });
  } catch (error) {
    console.error("Get categories error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve categories",
    });
  }
};


export const updateCategoryController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsedParams = categoryIdSchema.safeParse(req.params);

    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });

      return;
    }

    const category = await updateCategory(parsedParams.data.id, req.body);

    if (!category) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });

      return;
    }

    res.status(200).json({
      success: true,
      message: "Category updated successfully",
      data: category,
    });
  } catch (error) {
    console.error("Update category error:", error);

    const mongoError = error as {
      code?: number;
      keyValue?: Record<string, unknown>;
    };

    if (mongoError.code === 11000) {
      const duplicateField = Object.keys(
        mongoError.keyValue ?? {}
      )[0];

      res.status(409).json({
        success: false,
        message: `Category ${duplicateField ?? "field"} already exists`,
      });

      return;
    }

    res.status(500).json({
      success: false,
      message: "Failed to update category",
    });
  }
};


export const getCategoryByIdController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsedParams = categoryIdSchema.safeParse(req.params);

    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });

      return;
    }

    const category = await getCategoryById(parsedParams.data.id);

    if (!category) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });

      return;
    }

    res.status(200).json({
      success: true,
      message: "Category retrieved successfully",
      data: category,
    });
  } catch (error) {
    console.error("Get category by ID error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve category",
    });
  }
};


export const deactivateCategoryController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsedParams = categoryIdSchema.safeParse(req.params);

    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });

      return;
    }

    const category = await deactivateCategory(parsedParams.data.id);

    if (!category) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });

      return;
    }

    res.status(200).json({
      success: true,
      message: "Category deactivated successfully",
      data: category,
    });
  } catch (error) {
    console.error("Deactivate category error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to deactivate category",
    });
  }
};


export const getActiveCategoriesController = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const categories = await getActiveCategories();

    res.status(200).json({
      success: true,
      message: "Active categories retrieved successfully",
      data: categories,
    });
  } catch (error) {
    console.error("Get active categories error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve active categories",
    });
  }
};

export const activateCategoryController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsedParams = categoryIdSchema.safeParse(req.params);

    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
      return;
    }

    const category = await activateCategory(parsedParams.data.id);

    if (!category) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Category activated successfully",
      data: category,
    });
  } catch (error) {
    console.error("Activate category error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to activate category",
    });
  }
};

export const deleteCategoryController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedParams = categoryIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid category ID",
    });
    return;
  }

  try {
    const category = await getCategoryById(parsedParams.data.id);

    if (!category) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });
      return;
    }

    res.status(501).json({
      success: false,
      message:
        "Category deletion is unavailable until collection requests can be checked. No changes were made.",
    });
  } catch (error) {
    console.error(
      "Delete category error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to delete category",
    });
  }
};