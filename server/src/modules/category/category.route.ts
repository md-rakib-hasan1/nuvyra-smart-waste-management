
import { Router } from "express";

import {
  createCategoryController,
  getAllCategoriesController,
  updateCategoryController,
  getCategoryByIdController,
  deactivateCategoryController,
  activateCategoryController,
  getActiveCategoriesController,
} from "./category.controller.js";

import { validateRequest } from "../../middlewares/validate-request.js";

import { createCategorySchema,
         updateCategorySchema,
 } from "./category.validation.js";

const router = Router();

// Create a new category
router.post(
  "/",
  validateRequest(createCategorySchema),
  createCategoryController
);

// Deactivate a category
router.patch(
  "/:id/deactivate",
  deactivateCategoryController
);

// Activate a category
router.patch(
  "/:id/activate",
  activateCategoryController
);

// Update an existing category
router.patch(
  "/:id",
  validateRequest(updateCategorySchema),
  updateCategoryController
);

// Get all active categories (Public)
router.get("/active", getActiveCategoriesController);

// Get a category by ID
router.get("/:id", getCategoryByIdController);

// Get all categories
router.get("/", getAllCategoriesController);

export default router;
