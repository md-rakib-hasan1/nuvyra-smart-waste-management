import type { Request, Response } from "express";
import {
  AssignedCollectionRequestNotFoundError,
  AssignedCollectionRequestStateError,
  calculateAndSaveFinalCollectionFee,
  collectAssignedCollectionRequest,
  getAssignedCollectionRequestById,
  getAssignedCollectionRequests,
  InvalidCollectionCategorySelectionError,
  InvalidCollectedRequestFeeDataError,
  scheduleAssignedCollectionRequest,
} from "./operator-request.service.js";
import {
  assignedCollectionRequestIdSchema,
  type CollectAssignedCollectionRequestInput,
  type ScheduleAssignedCollectionRequestInput,
} from "./operator-request.validation.js";

const handleWorkflowError = (error: unknown, res: Response): void => {
  if (error instanceof AssignedCollectionRequestNotFoundError) {
    res.status(404).json({
      success: false,
      message: "Assigned collection request not found",
    });
    return;
  }

  if (error instanceof AssignedCollectionRequestStateError) {
    res.status(409).json({
      success: false,
      message: "Collection request is not at the required workflow stage",
    });
    return;
  }

  if (error instanceof InvalidCollectionCategorySelectionError) {
    res.status(400).json({
      success: false,
      message:
        "Actual weights must be provided exactly once for every selected waste category",
    });
    return;
  }

  if (error instanceof InvalidCollectedRequestFeeDataError) {
    res.status(409).json({
      success: false,
      message:
        "Final fee cannot be calculated until every collected weight and saved category price is valid",
    });
    return;
  }

  console.error(
    "Operator collection workflow error:",
    error instanceof Error ? error.name : "Unknown error"
  );
  res.status(500).json({
    success: false,
    message: "Failed to update collection request",
  });
};

const runAssignedRequestAction = async <TData extends
  | ScheduleAssignedCollectionRequestInput
  | CollectAssignedCollectionRequestInput>(
  req: Request,
  res: Response,
  action: (
    requestId: string,
    operatorId: string,
    data: TData
  ) => Promise<unknown>,
  data: TData,
  successMessage: string
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  const parsedParams = assignedCollectionRequestIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection request ID",
    });
    return;
  }

  try {
    const request = await action(
      parsedParams.data.id,
      req.user.id,
      data
    );

    res.status(200).json({
      success: true,
      message: successMessage,
      data: request,
    });
  } catch (error) {
    handleWorkflowError(error, res);
  }
};

export const getAssignedCollectionRequestsController = async (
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
    const requests = await getAssignedCollectionRequests(req.user.id);

    res.status(200).json({
      success: true,
      message: "Assigned collection requests retrieved successfully",
      data: requests,
    });
  } catch (error) {
    console.error(
      "Get assigned collection requests error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve assigned collection requests",
    });
  }
};

export const getAssignedCollectionRequestByIdController = async (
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

  const parsedParams = assignedCollectionRequestIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection request ID",
    });
    return;
  }

  try {
    const request = await getAssignedCollectionRequestById(
      parsedParams.data.id,
      req.user.id
    );

    if (!request) {
      res.status(404).json({
        success: false,
        message: "Assigned collection request not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Assigned collection request retrieved successfully",
      data: request,
    });
  } catch (error) {
    console.error(
      "Get assigned collection request error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve assigned collection request",
    });
  }
};

export const scheduleAssignedCollectionRequestController = (
  req: Request,
  res: Response
): Promise<void> =>
  runAssignedRequestAction(
    req,
    res,
    scheduleAssignedCollectionRequest,
    req.body,
    "Pickup scheduled successfully"
  );

export const collectAssignedCollectionRequestController = (
  req: Request,
  res: Response
): Promise<void> =>
  runAssignedRequestAction(
    req,
    res,
    collectAssignedCollectionRequest,
    req.body,
    "Collection recorded successfully"
  );

export const calculateAssignedRequestFinalFeeController = async (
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

  const parsedParams = assignedCollectionRequestIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection request ID",
    });
    return;
  }

  try {
    const request = await calculateAndSaveFinalCollectionFee(
      parsedParams.data.id,
      req.user.id
    );

    res.status(200).json({
      success: true,
      message: "Final collection fee calculated successfully",
      data: request,
    });
  } catch (error) {
    handleWorkflowError(error, res);
  }
};
