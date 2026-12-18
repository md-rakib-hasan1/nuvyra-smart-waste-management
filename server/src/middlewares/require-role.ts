import type { NextFunction, Request, Response } from "express";

export type UserRole = "admin" | "operator" | "customer";

export const requireRole = (
  allowedRoles: UserRole | readonly UserRole[]
) => {
  const roles: readonly string[] =
    typeof allowedRoles === "string" ? [allowedRoles] : allowedRoles;

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const role: unknown = req.user.role;
    const userRole = typeof role === "string" ? role : "customer";

    if (!roles.includes(userRole)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource",
      });
      return;
    }

    next();
  };
};
