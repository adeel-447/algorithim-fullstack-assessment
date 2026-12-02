import { createGoogleGenerativeAI } from "@ai-sdk/google";

export const GEMINI_MODEL_ID = "gemini-3.8-flash";

export function getGeminiModel() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set.");
  }

  const google = createGoogleGenerativeAI({ apiKey });
  return google(GEMINI_MODEL_ID);
}
