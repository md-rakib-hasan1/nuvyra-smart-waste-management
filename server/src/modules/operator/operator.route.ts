import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import { createOperatorController } from "./operator.controller.js";
import { createOperatorSchema } from "./operator.validation.js";

const router = Router();

router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest(createOperatorSchema),
  createOperatorController
);

export default router;
