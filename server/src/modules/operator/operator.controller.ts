import type { Request, Response } from "express";
import {
  createOperator,
  DuplicateOperatorEmailError,
} from "./operator.service.js";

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
