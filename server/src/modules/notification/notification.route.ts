import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import {
  getUserNotificationsController,
  markAllUserNotificationsReadController,
  markUserNotificationReadController,
} from "./notification.controller.js";

const router = Router();

router.use(requireAuth);
router.get("/", getUserNotificationsController);
router.patch("/read-all", markAllUserNotificationsReadController);
router.patch("/:id/read", markUserNotificationReadController);

export default router;
