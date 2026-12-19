import type { Request, Response } from "express";
import { getAdminDashboardStats } from "./dashboard.service.js";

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
