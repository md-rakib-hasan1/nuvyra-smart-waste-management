import type { Request, Response } from "express";
import {
  getAdminDashboardStats,
  getCustomerDashboardStats,
  getOperatorDashboardStats,
} from "./dashboard.service.js";

export const getAdminDashboardController = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const stats = await getAdminDashboardStats();

    res.status(200).json({
      success: true,
      message: "Admin dashboard statistics retrieved successfully",
      data: stats,
    });
  } catch (error) {
    console.error(
      "Get admin dashboard statistics error:",
      error instanceof Error ? error.name : "UnknownError"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve admin dashboard statistics",
    });
  }
};

export const getOperatorDashboardController = async (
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
    const stats = await getOperatorDashboardStats(req.user.id);
    res.status(200).json({
      success: true,
      message: "Operator dashboard statistics retrieved successfully",
      data: stats,
    });
  } catch (error) {
    console.error(
      "Get operator dashboard statistics error:",
      error instanceof Error ? error.name : "UnknownError"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve operator dashboard statistics",
    });
  }
};

export const getCustomerDashboardController = async (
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
    const stats = await getCustomerDashboardStats(req.user.id);
    res.status(200).json({
      success: true,
      message: "Customer dashboard statistics retrieved successfully",
      data: stats,
    });
  } catch (error) {
    console.error(
      "Get customer dashboard statistics error:",
      error instanceof Error ? error.name : "UnknownError"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve customer dashboard statistics",
    });
  }
};
