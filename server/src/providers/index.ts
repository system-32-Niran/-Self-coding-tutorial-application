import { ClaudeProvider } from "./claudeProvider.js";
import { GeminiProvider } from "./geminiProvider.js";
import { MockProvider } from "./mockProvider.js";
import { OpenAiProvider } from "./openAiProvider.js";
import { CLAUDE_KEY_NAMES, GEMINI_KEY_NAMES, loadRuntimeEnv, OPENAI_KEY_NAMES, readFirstEnv } from "../env.js";
import type { AiProvider, ProviderMode } from "../types.js";

export function getProvider(mode: ProviderMode, extraEnvDirs: Array<string | undefined> = []): AiProvider {
  loadRuntimeEnv(extraEnvDirs);

  if (mode === "openai") {
    const apiKey = readFirstEnv(OPENAI_KEY_NAMES);
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not configured. Use mock provider or add the key to .env.");
    }
    return new OpenAiProvider(apiKey, process.env.OPENAI_MODEL ?? "gpt-5.5");
  }

  if (mode === "claude") {
    const apiKey = readFirstEnv(CLAUDE_KEY_NAMES);
    if (!apiKey) {
      throw new Error("CLAUDE_API_KEY is not configured. The app also accepts ANTHROPIC_API_KEY in .env.");
    }
    return new ClaudeProvider(apiKey, process.env.CLAUDE_MODEL ?? "claude-sonnet-4-5");
  }

  if (mode === "gemini") {
    const apiKey = readFirstEnv(GEMINI_KEY_NAMES);
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured. The app also accepts GOOGLE_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY in .env.");
    }
    return new GeminiProvider(apiKey, process.env.GEMINI_MODEL ?? "gemini-3.5-flash");
  }

  return new MockProvider();
}
