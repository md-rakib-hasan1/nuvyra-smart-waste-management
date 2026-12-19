
import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

import {
  createCategoryController,
  deleteCategoryController,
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
  requireAuth,
  requireRole("admin"),
  validateRequest(createCategorySchema),
  createCategoryController
);

// Deactivate a category
router.patch(
  "/:id/deactivate",
  requireAuth,
  requireRole("admin"),
  deactivateCategoryController
);

// Activate a category
router.patch(
  "/:id/activate",
  requireAuth,
  requireRole("admin"),
  activateCategoryController
);

// Update an existing category
router.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validateRequest(updateCategorySchema),
  updateCategoryController
);

// Get all active categories (Public)
router.get("/active", getActiveCategoriesController);

// Get a category by ID
router.get(
  "/:id",
  requireAuth,
  requireRole("admin"),
  getCategoryByIdController
);

// Get all categories
router.get("/", requireAuth, requireRole("admin"), getAllCategoriesController);

// Referenced categories are deactivated to preserve request history.
router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  deleteCategoryController
);

export default router;
