import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  activateCollectionAreaController,
  createCollectionAreaController,
  deactivateCollectionAreaController,
  deleteCollectionAreaController,
  getActiveCollectionAreasController,
  getAllCollectionAreasController,
  getCollectionAreaByIdController,
  updateCollectionAreaController,
} from "./collection-area.controller.js";
import {
  createCollectionAreaSchema,
  updateCollectionAreaSchema,
} from "./collection-area.validation.js";

const router = Router();

router.get("/active", getActiveCollectionAreasController);

router.use(requireAuth, requireRole("admin"));

router.post(
  "/",
  validateRequest(createCollectionAreaSchema),
  createCollectionAreaController
);
router.get("/", getAllCollectionAreasController);
router.get("/:id", getCollectionAreaByIdController);
router.patch(
  "/:id",
  validateRequest(updateCollectionAreaSchema),
  updateCollectionAreaController
);
router.patch("/:id/activate", activateCollectionAreaController);
router.patch("/:id/deactivate", deactivateCollectionAreaController);
router.delete("/:id", deleteCollectionAreaController);

export default router;
