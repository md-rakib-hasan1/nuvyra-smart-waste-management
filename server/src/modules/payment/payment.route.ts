import express, { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  getCustomerPaymentHistoryController,
  getCustomerPaymentStatusController,
  getCustomerPaymentTransactionByIdController,
  startCheckoutController,
  stripeWebhookController,
} from "./payment.controller.js";
import { startCheckoutBodySchema } from "./payment.validation.js";

const router = Router();

router.post(
  "/stripe/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhookController
);

router.use(express.json());

router.post(
  "/requests/:requestId/checkout",
  requireAuth,
  requireRole("customer"),
  validateRequest(startCheckoutBodySchema),
  startCheckoutController
);

router.get(
  "/history",
  requireAuth,
  requireRole("customer"),
  getCustomerPaymentHistoryController
);

router.get(
  "/transactions/:transactionId",
  requireAuth,
  requireRole("customer"),
  getCustomerPaymentTransactionByIdController
);

router.get(
  "/requests/:requestId/status",
  requireAuth,
  requireRole("customer"),
  getCustomerPaymentStatusController
);

export default router;
