import type { Request, Response } from "express";
import {
  createCollectionRequest,
  cancelCustomerCollectionRequest,
  CustomerCollectionRequestNotFoundError,
  CustomerCollectionRequestStateError,
  getCustomerCollectionRequestById,
  getCustomerCollectionRequests,
  InvalidCollectionRequestReferenceError,
} from "./collection-request.service.js";
import {
  collectionRequestIdSchema,
  customerCollectionRequestListQuerySchema,
} from "./collection-request.validation.js";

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

export const getCustomerCollectionRequestByIdController = async (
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

  const parsedParams = collectionRequestIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection request ID",
    });
    return;
  }

  try {
    const request = await getCustomerCollectionRequestById(
      parsedParams.data.id,
      req.user.id
    );

    if (!request) {
      res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Collection request retrieved successfully",
      data: request,
    });
  } catch (error) {
    console.error(
      "Get customer collection request error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve collection request",
    });
  }
};

export const cancelCustomerCollectionRequestController = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }
  const parsedParams = collectionRequestIdSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({ success: false, message: "Invalid collection request ID" });
    return;
  }
  try {
    const request = await cancelCustomerCollectionRequest(
      parsedParams.data.id,
      req.user.id
    );
    res.status(200).json({
      success: true,
      message: "Collection request cancelled successfully",
      data: request,
    });
  } catch (error) {
    if (error instanceof CustomerCollectionRequestNotFoundError) {
      res.status(404).json({ success: false, message: "Collection request not found" });
      return;
    }
    if (error instanceof CustomerCollectionRequestStateError) {
      res.status(409).json({
        success: false,
        message: "This collection request can no longer be cancelled",
      });
      return;
    }
    console.error(
      "Cancel customer collection request error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({ success: false, message: "Failed to cancel collection request" });
  }
};

export const getCustomerCollectionRequestsController = async (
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

  const parsedQuery = customerCollectionRequestListQuerySchema.safeParse(
    req.query
  );

  if (!parsedQuery.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection request filters",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await getCustomerCollectionRequests(
      req.user.id,
      parsedQuery.data
    );

    res.status(200).json({
      success: true,
      message: "Collection requests retrieved successfully",
      data: result.requests,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error(
      "Get customer collection requests error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve collection requests",
    });
  }
};
