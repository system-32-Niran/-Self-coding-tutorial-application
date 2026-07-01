import { ClaudeProvider } from "./claudeProvider.js";
import { GeminiProvider } from "./geminiProvider.js";
import { MockProvider } from "./mockProvider.js";
import { OpenAiProvider } from "./openAiProvider.js";
import type { AiProvider, ProviderMode } from "../types.js";

export function getProvider(mode: ProviderMode): AiProvider {
  if (mode === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY chưa được cấu hình. Hãy dùng mock provider hoặc thêm key vào .env.");
    }
    return new OpenAiProvider(apiKey, process.env.OPENAI_MODEL ?? "gpt-5.5");
  }

  if (mode === "claude") {
    const apiKey = process.env.CLAUDE_API_KEY;
    if (!apiKey) {
      throw new Error("CLAUDE_API_KEY chưa được cấu hình. Hãy dùng mock provider hoặc thêm key vào .env.");
    }
    return new ClaudeProvider(apiKey, process.env.CLAUDE_MODEL ?? "claude-sonnet-4-5");
  }

  if (mode === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY chưa được cấu hình. Hãy dùng mock provider hoặc thêm key vào .env.");
    }
    return new GeminiProvider(apiKey, process.env.GEMINI_MODEL ?? "gemini-3.5-flash");
  }

  return new MockProvider();
}
