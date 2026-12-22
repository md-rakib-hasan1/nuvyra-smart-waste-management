import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  approveCollectionRequestController,
  assignCollectionRequestController,
  getCollectionRequestByIdController,
  getCollectionRequestsController,
  rejectCollectionRequestController,
} from "./admin-request.controller.js";
import {
  calculateAssignedRequestFinalFeeController,
  collectAssignedCollectionRequestController,
  completeAssignedCollectionRequestController,
  getAssignedCollectionRequestByIdController,
  getAssignedCollectionRequestsController,
  processAssignedCollectionRecyclingCategoryController,
  recordAssignedCollectionRecyclingController,
  scheduleAssignedCollectionRequestController,
} from "./operator-request.controller.js";
import {
  calculateFinalFeeBodySchema,
  collectAssignedCollectionRequestSchema,
  recordAssignedCollectionRecyclingSchema,
  scheduleAssignedCollectionRequestSchema,
} from "./operator-request.validation.js";
import {
  approveCollectionRequestSchema,
  assignCollectionRequestSchema,
  rejectCollectionRequestSchema,
} from "./admin-request.validation.js";
import {
  createCollectionRequestController,
  cancelCustomerCollectionRequestController,
  getCustomerCollectionRequestByIdController,
  getCustomerCollectionRequestsController,
} from "./collection-request.controller.js";
import { createCollectionRequestSchema } from "./collection-request.validation.js";

const router = Router();

router.post(
  "/",
  requireAuth,
  requireRole("customer"),
  validateRequest(createCollectionRequestSchema),
  createCollectionRequestController
);
router.get(
  "/mine/:id",
  requireAuth,
  requireRole("customer"),
  getCustomerCollectionRequestByIdController
);
router.patch(
  "/mine/:id/cancel",
  requireAuth,
  requireRole("customer"),
  cancelCustomerCollectionRequestController
);
// Registered before the admin `/:id` route below so `/mine` never matches
// the `:id` wildcard. Identity comes from the session, not the query.
router.get(
  "/mine",
  requireAuth,
  requireRole("customer"),
  getCustomerCollectionRequestsController
);

router.get(
  "/assigned",
  requireAuth,
  requireRole("operator"),
  getAssignedCollectionRequestsController
);
router.get(
  "/assigned/:id",
  requireAuth,
  requireRole("operator"),
  getAssignedCollectionRequestByIdController
);
router.patch(
  "/assigned/:id/schedule",
  requireAuth,
  requireRole("operator"),
  validateRequest(scheduleAssignedCollectionRequestSchema),
  scheduleAssignedCollectionRequestController
);
router.patch(
  "/assigned/:id/collect",
  requireAuth,
  requireRole("operator"),
  validateRequest(collectAssignedCollectionRequestSchema),
  collectAssignedCollectionRequestController
);
router.patch(
  "/assigned/:id/final-fee",
  requireAuth,
  requireRole("operator"),
  validateRequest(calculateFinalFeeBodySchema),
  calculateAssignedRequestFinalFeeController
);
router.patch(
  "/assigned/:id/recycling",
  requireAuth,
  requireRole("operator"),
  validateRequest(recordAssignedCollectionRecyclingSchema),
  recordAssignedCollectionRecyclingController
);
router.patch(
  "/assigned/:id/recycling/:categoryId/process",
  requireAuth,
  requireRole("operator"),
  validateRequest(calculateFinalFeeBodySchema),
  processAssignedCollectionRecyclingCategoryController
);
router.patch(
  "/assigned/:id/complete",
  requireAuth,
  requireRole("operator"),
  validateRequest(calculateFinalFeeBodySchema),
  completeAssignedCollectionRequestController
);

router.get(
  "/",
  requireAuth,
  requireRole("admin"),
  getCollectionRequestsController
);
router.get(
  "/:id",
  requireAuth,
  requireRole("admin"),
  getCollectionRequestByIdController
);
router.patch(
  "/:id/approve",
  requireAuth,
  requireRole("admin"),
  validateRequest(approveCollectionRequestSchema),
  approveCollectionRequestController
);
router.patch(
  "/:id/reject",
  requireAuth,
  requireRole("admin"),
  validateRequest(rejectCollectionRequestSchema),
  rejectCollectionRequestController
);
router.patch(
  "/:id/assign",
  requireAuth,
  requireRole("admin"),
  validateRequest(assignCollectionRequestSchema),
  assignCollectionRequestController
);

export default router;
