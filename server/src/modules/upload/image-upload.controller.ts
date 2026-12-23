import { ObjectId } from "mongodb";
import type { Request, Response } from "express";
import { getAuthDatabase } from "../../config/auth.js";
import { CloudinaryConfigurationError } from "../../config/cloudinary.js";
import { getAssignedCollectionRequestById } from "../collection-request/operator-request.service.js";
import {
  CloudinaryUploadError,
  uploadImageBuffer,
} from "./image-upload.service.js";
import { imageUploadPurposeSchema } from "./image-upload.validation.js";

const allowedRolesByPurpose = {
  "category-image": ["admin"],
  "profile-image": ["customer", "operator", "admin"],
  "waste-image": ["customer"],
  "collection-proof": ["operator"],
} as const;

export const uploadImageController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  const parsedBody = imageUploadPurposeSchema.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({
      success: false,
      message: "Invalid image upload purpose",
      errors: parsedBody.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  const { purpose } = parsedBody.data;
  const userRole = req.user.role;
  if (
    !allowedRolesByPurpose[purpose].some(
      (allowedRole) => allowedRole === userRole
    )
  ) {
    res.status(403).json({
      success: false,
      message: "You do not have permission to upload this image type",
    });
    return;
  }

  if (!req.file) {
    res.status(400).json({
      success: false,
      message: "A supported image file is required",
    });
    return;
  }

  try {
    if (purpose === "collection-proof") {
      const requestId = parsedBody.data.requestId;
      if (!requestId) {
        res.status(400).json({
          success: false,
          message: "Collection request ID is required for collection proof",
        });
        return;
      }

      const request = await getAssignedCollectionRequestById(
        requestId,
        req.user.id
      );

      if (!request) {
        res.status(404).json({
          success: false,
          message: "Assigned collection request not found",
        });
        return;
      }

      if (request.status !== "SCHEDULED") {
        res.status(409).json({
          success: false,
          message:
            "Collection proof can only be uploaded for scheduled requests",
        });
        return;
      }
    }

    const imageUrl = await uploadImageBuffer(req.file.buffer, purpose);

    if (purpose === "profile-image") {
      if (!ObjectId.isValid(req.user.id)) {
        res.status(401).json({
          success: false,
          message: "Authenticated user ID is invalid",
        });
        return;
      }

      const update = await getAuthDatabase()
        .collection("user")
        .updateOne(
          {
            _id: ObjectId.createFromHexString(req.user.id),
            role: req.user.role,
          },
          { $set: { image: imageUrl, updatedAt: new Date() } }
        );

      if (update.matchedCount !== 1) {
        res.status(404).json({
          success: false,
          message: "Authenticated user was not found",
        });
        return;
      }
    }

    res.status(201).json({
      success: true,
      message: "Image uploaded successfully",
      data: { imageUrl, purpose },
    });
  } catch (error) {
    if (error instanceof CloudinaryConfigurationError) {
      res.status(503).json({
        success: false,
        message: "Image uploads are not configured",
      });
      return;
    }

    if (error instanceof CloudinaryUploadError) {
      res.status(502).json({
        success: false,
        message: "Image provider could not process the upload",
      });
      return;
    }

    console.error(
      "Image upload error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to upload image",
    });
  }
};
