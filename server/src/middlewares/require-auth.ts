import { fromNodeHeaders } from "better-auth/node";
import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { getAuth, getAuthDatabase } from "../config/auth.js";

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

    if (req.user.role === "operator") {
      if (!ObjectId.isValid(req.user.id)) {
        res.status(403).json({
          success: false,
          message: "Operator account is unavailable",
        });
        return;
      }

      const operator = await getAuthDatabase()
        .collection("user")
        .findOne(
          {
            _id: new ObjectId(req.user.id),
            role: "operator",
          },
          { projection: { _id: 1, isActive: 1 } }
        );

      if (!operator || operator.isActive === false) {
        res.status(403).json({
          success: false,
          message: "Operator account is unavailable or deactivated",
        });
        return;
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};
