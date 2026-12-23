
import type { Request, Response } from "express";
import { GeminiConfigurationError } from "../../config/gemini.js";
import {
  answerRecyclingQuestion,
  GeminiProviderError,
} from "./recycling-assistant.service.js";

export const askRecyclingAssistantController = async (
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
    const answer = await answerRecyclingQuestion(req.body.question);

    res.status(200).json({
      success: true,
      message: "Recycling guidance generated successfully",
      data: { answer },
    });
  } catch (error) {
    if (error instanceof GeminiConfigurationError) {
      res.status(503).json({
        success: false,
        message: "Recycling assistant is not configured",
      });
      return;
    }

    if (error instanceof GeminiProviderError) {
      console.error("Recycling assistant provider error:", {
        name: error.providerErrorName,
        status: error.providerErrorStatus,
        message: error.providerErrorMessage,
      });

      res.status(502).json({
        success: false,
        message: "Recycling assistant could not generate a response",
      });
      return;
    }

    console.error(
      "Recycling assistant error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    res.status(500).json({
      success: false,
      message: "Recycling assistant request failed",
    });
  }
};
