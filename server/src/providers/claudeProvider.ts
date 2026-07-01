import { buildCommentPreview } from "../fileSystem.js";
import { jsonTask, SYSTEM_PROMPT } from "../prompts.js";
import type { AiProvider, CodeReviewResult, CommentPreview, GuideDetail, GuideSession, SkillCardInput } from "../types.js";
import { parseProviderJson } from "./providerJson.js";
import { detailOutputShape, guideOutputShape, reviewOutputShape } from "./providerShapes.js";

export class ClaudeProvider implements AiProvider {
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
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 4096,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: jsonTask(taskName, payload) }]
      })
    });

    if (!response.ok) {
      throw new Error(`Claude API loi ${response.status}: ${await response.text()}`);
    }

    const data = (await response.json()) as { content?: Array<{ type: string; text?: string }> };
    const text = data.content
      ?.filter((part) => part.type === "text")
      .map((part) => part.text ?? "")
      .join("\n")
      .trim();
    if (!text) throw new Error("Claude khong tra ve noi dung");
    return parseProviderJson<T>("Claude", text);
  }
}
