import { Router } from "express";
import { requireAuth } from "../../middlewares/require-auth.js";
import { receiveImageUpload } from "./image-upload.middleware.js";
import { uploadImageController } from "./image-upload.controller.js";

const router = Router();

router.post(
  "/images",
  requireAuth,
  receiveImageUpload,
  uploadImageController
);

export default router;
