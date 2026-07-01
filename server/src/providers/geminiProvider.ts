import { buildCommentPreview } from "../fileSystem.js";
import { jsonTask, SYSTEM_PROMPT } from "../prompts.js";
import type { AiProvider, CodeReviewResult, CommentPreview, GuideDetail, GuideSession, SkillCardInput } from "../types.js";
import { extractTextByKeys, parseProviderJson } from "./providerJson.js";
import { detailOutputShape, guideOutputShape, reviewOutputShape } from "./providerShapes.js";

export class GeminiProvider implements AiProvider {
  constructor(
    private apiKey: string,
    private model: string
  ) {}

  async createGuide(input: Parameters<AiProvider["createGuide"]>[0]) {
    return this.callJson<Omit<GuideSession, "id"> & { suggestedSkills: SkillCardInput[] }>("create_guide", {
      ...input,
      outputShape: guideOutputShape()
    });
  }

  async getGuideDetail(input: Parameters<AiProvider["getGuideDetail"]>[0]) {
    return this.callJson<{ detail: GuideDetail; suggestedSkills: SkillCardInput[] }>("guide_detail", {
      ...input,
      outputShape: detailOutputShape()
    });
  }

  async analyzeCode(input: Parameters<AiProvider["analyzeCode"]>[0]) {
    return this.callJson<CodeReviewResult>("analyze_code", {
      ...input,
      outputShape: reviewOutputShape()
    });
  }

  async createCommentPreview(input: Parameters<AiProvider["createCommentPreview"]>[0]): Promise<CommentPreview> {
    const result = await this.callJson<{ guideText: string }>("comment_preview", {
      ...input,
      outputShape: { guideText: "short Vietnamese comment text only; no full code solution" }
    });
    return buildCommentPreview(input.relativePath, input.code, result.guideText);
  }

  private async callJson<T>(taskName: string, payload: unknown): Promise<T> {
    const modelPath = this.model.startsWith("models/") ? this.model : `models/${this.model}`;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/${modelPath}:generateContent?key=${encodeURIComponent(this.apiKey)}`, {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }]
        },
        contents: [
          {
            role: "user",
            parts: [{ text: jsonTask(taskName, payload) }]
          }
        ],
        generationConfig: {
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API loi ${response.status}: ${await response.text()}`);
    }

    const data = await response.json();
    const text = extractTextByKeys(data);
    if (!text) throw new Error("Gemini khong tra ve noi dung");
    return parseProviderJson<T>("Gemini", text);
  }
}
