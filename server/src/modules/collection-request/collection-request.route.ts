import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import { createCollectionRequestController } from "./collection-request.controller.js";
import { createCollectionRequestSchema } from "./collection-request.validation.js";

const router = Router();

router.post(
  "/",
  requireAuth,
  requireRole("customer"),
  validateRequest(createCollectionRequestSchema),
  createCollectionRequestController
);

export default router;
