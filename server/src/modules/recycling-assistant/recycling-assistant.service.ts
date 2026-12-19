import type { GoogleGenAI } from "@google/genai";
import WasteCategoryModel from "../../models/waste-category.model.js";
import { getGeminiClient } from "../../config/gemini.js";

export class GeminiProviderError extends Error {
  readonly providerErrorName: string;

  constructor(providerErrorName: string) {
    super("Gemini could not generate a response");
    this.name = "GeminiProviderError";
    this.providerErrorName = providerErrorName;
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
      model: "gemini-3.8-flash",
      contents: `Active NUVYRA waste categories:\n${categoriesContext}\n\nQuestion: ${question}`,
      config: {
        systemInstruction,
        temperature: 0.3,
        maxOutputTokens: 700,
      },
    });
  } catch (error) {
    throw new GeminiProviderError(
      error instanceof Error ? error.name : "UnknownError"
    );
  }

  const answer = response.text?.trim();
  if (!answer) {
    throw new GeminiProviderError("EmptyResponse");
  }

  return answer;
};
