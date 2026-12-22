import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";
import {
  getAdminDashboardController,
  getCustomerDashboardController,
} from "./dashboard.controller.js";

const router = Router();

router.get(
  "/customer",
  requireAuth,
  requireRole("customer"),
  getCustomerDashboardController
);

router.get(
  "/admin",
  requireAuth,
  requireRole("admin"),
  getAdminDashboardController
);

export default router;
