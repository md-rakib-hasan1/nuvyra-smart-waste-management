import type { Request, Response } from "express";
import {
  approveCollectionRequest,
  assignCollectionRequest,
  CollectionRequestNotFoundError,
  getCollectionRequestById,
  getCollectionRequests,
  InvalidCollectionRequestStateError,
  InvalidOperatorAssignmentError,
  rejectCollectionRequest,
} from "./admin-request.service.js";
import {
  collectionRequestIdSchema,
  collectionRequestListQuerySchema,
} from "./admin-request.validation.js";

export const getCollectionRequestsController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedQuery = collectionRequestListQuerySchema.safeParse(req.query);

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
    const result = await getCollectionRequests(parsedQuery.data);

    res.status(200).json({
      success: true,
      message: "Collection requests retrieved successfully",
      data: result.requests,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error(
      "Get collection requests error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve collection requests",
    });
  }
};

const handleRequestActionError = (
  error: unknown,
  res: Response,
  failureMessage: string
): void => {
  if (error instanceof CollectionRequestNotFoundError) {
    res.status(404).json({
      success: false,
      message: "Collection request not found",
    });
    return;
  }

  if (error instanceof InvalidCollectionRequestStateError) {
    res.status(409).json({
      success: false,
      message: "Collection request cannot be changed from its current status",
    });
    return;
  }

  if (error instanceof InvalidOperatorAssignmentError) {
    res.status(400).json({
      success: false,
      message: "Selected Operator does not exist or is inactive",
    });
    return;
  }

  console.error(
    failureMessage,
    error instanceof Error ? error.name : "Unknown error"
  );
  res.status(500).json({
    success: false,
    message: failureMessage,
  });
};

const runRequestAction = async (
  req: Request,
  res: Response,
  action: (id: string) => Promise<unknown>,
  successMessage: string,
  failureMessage: string
): Promise<void> => {
  const parsedParams = collectionRequestIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection request ID",
    });
    return;
  }

  try {
    const request = await action(parsedParams.data.id);

    res.status(200).json({
      success: true,
      message: successMessage,
      data: request,
    });
  } catch (error) {
    handleRequestActionError(error, res, failureMessage);
  }
};

export const getCollectionRequestByIdController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedParams = collectionRequestIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection request ID",
    });
    return;
  }

  try {
    const request = await getCollectionRequestById(parsedParams.data.id);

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
      "Get collection request error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve collection request",
    });
  }
};

export const approveCollectionRequestController = (
  req: Request,
  res: Response
): Promise<void> =>
  runRequestAction(
    req,
    res,
    (id) => approveCollectionRequest(id, req.body.operatorId),
    "Collection request approved and Operator assigned successfully",
    "Failed to approve collection request"
  );

export const rejectCollectionRequestController = (
  req: Request,
  res: Response
): Promise<void> =>
  runRequestAction(
    req,
    res,
    (id) => rejectCollectionRequest(id, req.body.reason),
    "Collection request rejected successfully",
    "Failed to reject collection request"
  );

export const assignCollectionRequestController = (
  req: Request,
  res: Response
): Promise<void> =>
  runRequestAction(
    req,
    res,
    (id) => assignCollectionRequest(id, req.body.operatorId),
    "Collection request Operator reassigned successfully",
    "Failed to assign Operator to collection request"
  );
