import { GoogleGenAI } from "@google/genai";

export class GeminiConfigurationError extends Error {
  constructor() {
    super("Gemini is not configured");
    this.name = "GeminiConfigurationError";
  }
}

let client: GoogleGenAI | undefined;
let configuredApiKey: string | undefined;

export const getGeminiClient = (): GoogleGenAI => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new GeminiConfigurationError();
  }

  if (!client || configuredApiKey !== apiKey) {
    client = new GoogleGenAI({ apiKey });
    configuredApiKey = apiKey;
  }

  return client;
};
