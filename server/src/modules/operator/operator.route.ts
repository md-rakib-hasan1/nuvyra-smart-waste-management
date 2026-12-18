import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  createOperatorController,
  getAllOperatorsController,
  getOperatorByIdController,
} from "./operator.controller.js";
import { createOperatorSchema } from "./operator.validation.js";

const router = Router();

router.get("/", requireAuth, requireRole("admin"), getAllOperatorsController);
router.get("/:id", requireAuth, requireRole("admin"), getOperatorByIdController);

router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest(createOperatorSchema),
  createOperatorController
);

export default router;
