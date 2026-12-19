import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import { askRecyclingAssistantController } from "./recycling-assistant.controller.js";
import { recyclingAssistantQuestionSchema } from "./recycling-assistant.validation.js";

const router = Router();

router.post(
  "/ask",
  requireAuth,
  validateRequest(recyclingAssistantQuestionSchema),
  askRecyclingAssistantController
);

export default router;
