import type { Request, Response } from "express";
import {
  createOperator,
  deleteOperator,
  DuplicateOperatorEmailError,
  getAllOperators,
  getOperatorById,
  OperatorNotFoundError,
  setOperatorActiveState,
  updateOperator,
} from "./operator.service.js";
import {
  operatorDetailsQuerySchema,
  operatorIdSchema,
  operatorListQuerySchema,
} from "./operator.validation.js";

export const getAllOperatorsController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedQuery = operatorListQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({
      success: false,
      message: "Invalid Operator filters",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await getAllOperators(parsedQuery.data);

    res.status(200).json({
      success: true,
      message: "Operators retrieved successfully",
      data: result.operators,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error(
      "Get operators error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve operators",
    });
  }
};

export const getOperatorByIdController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedParams = operatorIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid operator ID",
    });
    return;
  }

  const parsedQuery = operatorDetailsQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({
      success: false,
      message: "Invalid Operator request pagination",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const operator = await getOperatorById(
      parsedParams.data.id,
      parsedQuery.data
    );

    if (!operator) {
      res.status(404).json({
        success: false,
        message: "Operator not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Operator retrieved successfully",
      data: operator,
    });
  } catch (error) {
    console.error(
      "Get operator error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve operator",
    });
  }
};

export const updateOperatorController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedParams = operatorIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid operator ID",
    });
    return;
  }

  try {
    const operator = await updateOperator(
      parsedParams.data.id,
      req.body
    );

    if (!operator) {
      res.status(404).json({
        success: false,
        message: "Operator not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Operator updated successfully",
      data: operator,
    });
  } catch (error) {
    console.error(
      "Update operator error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to update operator",
    });
  }
};

const setOperatorStatusController = async (
  req: Request,
  res: Response,
  isActive: boolean
): Promise<void> => {
  const parsedParams = operatorIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid operator ID",
    });
    return;
  }

  try {
    const operator = await setOperatorActiveState(
      parsedParams.data.id,
      isActive
    );

    if (!operator) {
      res.status(404).json({
        success: false,
        message: "Operator not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: `Operator ${isActive ? "activated" : "deactivated"} successfully`,
      data: operator,
    });
  } catch (error) {
    console.error(
      `${isActive ? "Activate" : "Deactivate"} operator error:`,
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: `Failed to ${isActive ? "activate" : "deactivate"} operator`,
    });
  }
};

export const activateOperatorController = (
  req: Request,
  res: Response
): Promise<void> => setOperatorStatusController(req, res, true);

export const deactivateOperatorController = (
  req: Request,
  res: Response
): Promise<void> => setOperatorStatusController(req, res, false);

export const deleteOperatorController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedParams = operatorIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid operator ID",
    });
    return;
  }

  try {
    const result = await deleteOperator(parsedParams.data.id);

    res.status(200).json({
      success: true,
      message:
        result.action === "deleted"
          ? "Unused Operator permanently deleted"
          : "Operator has collection records and was deactivated",
      data:
        result.action === "deactivated"
          ? { action: result.action, operator: result.operator }
          : { action: result.action },
    });
  } catch (error) {
    if (error instanceof OperatorNotFoundError) {
      res.status(404).json({
        success: false,
        message: "Operator not found",
      });
      return;
    }

    console.error(
      "Delete operator error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to delete operator",
    });
  }
};

export const createOperatorController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const operator = await createOperator(req.body);

    res.status(201).json({
      success: true,
      message: "Operator account created successfully",
      data: operator,
    });
  } catch (error) {
    if (error instanceof DuplicateOperatorEmailError) {
      res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
      return;
    }

    console.error(
      "Create operator error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to create operator account",
    });
  }
};
