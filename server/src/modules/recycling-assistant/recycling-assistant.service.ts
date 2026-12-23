
import type { GoogleGenAI } from "@google/genai";
import WasteCategoryModel from "../../models/waste-category.model.js";
import { getGeminiClient } from "../../config/gemini.js";

export class GeminiProviderError extends Error {
  readonly providerErrorName: string;
  readonly providerErrorMessage: string;
  readonly providerErrorStatus: string | number | undefined;

  constructor(
    providerErrorName: string,
    providerErrorMessage: string,
    providerErrorStatus?: string | number
  ) {
    super("Gemini could not generate a response");
    this.name = "GeminiProviderError";
    this.providerErrorName = providerErrorName;
    this.providerErrorMessage = providerErrorMessage;
    this.providerErrorStatus = providerErrorStatus;
  }
}

type AssistantClient = Pick<GoogleGenAI, "models">;

interface ActiveWasteCategory {
  name: string;
  description: string;
}

const systemInstruction = [
  "You are NUVYRA's recycling guidance assistant.",
  "Help with waste categories, common accepted waste, recycling methods, collection preparation, and waste reduction.",
  "Use the supplied active NUVYRA waste categories as the only source for what this platform currently accepts.",
  "Explain the NUVYRA customer collection workflow accurately and in clear, customer-friendly language: the customer selects active waste categories, enters estimated weights and pickup details, and submits a request; it begins as REQUESTED with payment status UNPAID; an admin reviews it and either approves it while assigning an active Operator or rejects it with a reason; the assigned Operator schedules pickup, collects the waste, and records actual collected weight for each category.",
  "Explain that the backend calculates the final collection fee from actual collected weights and the saved category price snapshots; the Operator cannot choose arbitrary prices. The customer then pays through the configured payment gateway. After successful payment, the Operator records recyclable and non-recyclable weights for each category, and marks the request completed once every category recycling record has been processed.",
  "Explain what customers can do at each stage, but never claim that you can create, approve, schedule, cancel, modify, or pay for a collection request.",
  "Never invent request-specific information or guarantee a pickup date. You cannot access an individual customer's requests, schedules, payment records, fees, or platform statistics.",
  "When giving general recycling advice, state that local rules can vary.",
  "Never invent or claim access to a user's collection records, schedules, payment details, fees, or platform statistics.",
  "If asked about private account data or platform statistics, explain that you cannot access that information.",
].join(" ");

const getActiveWasteCategories = async (): Promise<ActiveWasteCategory[]> =>
  WasteCategoryModel.find({ isActive: true })
    .select({ name: 1, description: 1 })
    .lean();

export const answerRecyclingQuestion = async (
  question: string,
  dependencies?: {
    client?: AssistantClient;
    activeCategories?: ActiveWasteCategory[];
  }
): Promise<string> => {
  const activeCategories =
    dependencies?.activeCategories ?? (await getActiveWasteCategories());

  const categoriesContext = activeCategories.length
    ? activeCategories
        .map(({ name, description }) => `- ${name}: ${description}`)
        .join("\n")
    : "No active NUVYRA waste categories are currently configured.";

  const client = dependencies?.client ?? getGeminiClient();

  let response;

  try {
    response = await client.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: `Active NUVYRA waste categories:\n${categoriesContext}\n\nQuestion: ${question}`,
      config: {
        systemInstruction,
        temperature: 0.3,
        maxOutputTokens: 700,
      },
    });
  } catch (error) {
    const providerError =
      error instanceof Error
        ? error
        : new Error("Unknown Gemini provider error");

    const errorDetails = error as {
      status?: unknown;
    };

    throw new GeminiProviderError(
      providerError.name,
      providerError.message.replace(
        /AIza[0-9A-Za-z_-]+/g,
        "[REDACTED]"
      ),
      typeof errorDetails.status === "string" ||
        typeof errorDetails.status === "number"
        ? errorDetails.status
        : undefined
    );
  }

  const answer = response.text?.trim();

  if (!answer) {
    throw new GeminiProviderError(
      "EmptyResponse",
      "Gemini returned an empty response"
    );
  }

  return answer;
};
