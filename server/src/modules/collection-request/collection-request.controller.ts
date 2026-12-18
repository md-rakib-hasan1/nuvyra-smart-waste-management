import type { Request, Response } from "express";
import {
  createCollectionRequest,
  InvalidCollectionRequestReferenceError,
} from "./collection-request.service.js";

export const createCollectionRequestController = async (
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

  try {
    const collectionRequest = await createCollectionRequest(
      {
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
      },
      req.body
    );

    res.status(201).json({
      success: true,
      message: "Pickup request created successfully",
      data: collectionRequest,
    });
  } catch (error) {
    if (error instanceof InvalidCollectionRequestReferenceError) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error(
      "Create pickup request error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to create pickup request",
    });
  }
};
