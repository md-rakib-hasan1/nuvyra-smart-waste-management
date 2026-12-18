import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  createOperatorController,
  deleteOperatorController,
  getAllOperatorsController,
  getOperatorByIdController,
  updateOperatorController,
  activateOperatorController,
  deactivateOperatorController,
} from "./operator.controller.js";
import {
  createOperatorSchema,
  updateOperatorSchema,
} from "./operator.validation.js";

const router = Router();

router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  deleteOperatorController
);

router.get("/", requireAuth, requireRole("admin"), getAllOperatorsController);
router.get("/:id", requireAuth, requireRole("admin"), getOperatorByIdController);

router.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validateRequest(updateOperatorSchema),
  updateOperatorController
);
router.patch(
  "/:id/activate",
  requireAuth,
  requireRole("admin"),
  activateOperatorController
);
router.patch(
  "/:id/deactivate",
  requireAuth,
  requireRole("admin"),
  deactivateOperatorController
);

router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest(createOperatorSchema),
  createOperatorController
);

export default router;
