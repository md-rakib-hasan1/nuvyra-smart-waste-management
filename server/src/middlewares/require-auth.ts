import { fromNodeHeaders } from "better-auth/node";
import type { NextFunction, Request, Response } from "express";
import { getAuth } from "../config/auth.js";

export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const sessionData = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!sessionData) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    req.user = sessionData.user;
    req.authSession = sessionData.session;
    next();
  } catch (error) {
    next(error);
  }
};
