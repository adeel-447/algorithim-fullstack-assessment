import { createOpenAI } from "@ai-sdk/openai";

/** OpenRouter model id (provider/model). Override with OPENROUTER_MODEL. */
export const AGENT_MODEL_ID =
  process.env.OPENROUTER_MODEL ?? "google/gemini-2.5-flash";

export function getAgentModel() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set.");
  }

  const openrouter = createOpenAI({
    apiKey,
    baseURL: "https://openrouter.ai/api/v1",
  });

  return openrouter.chat(AGENT_MODEL_ID);
}
