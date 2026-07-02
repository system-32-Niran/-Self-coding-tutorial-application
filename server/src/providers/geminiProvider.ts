import { buildCommentPreview } from "../fileSystem.js";
import { jsonTask, SYSTEM_PROMPT } from "../prompts.js";
import type { AiProvider, CodeReviewResult, CommentPreview, GuideDetail, GuideDetailPack, GuideDetailPackBatch, GuideSession, SkillCardInput } from "../types.js";
import { extractTextByKeys, parseProviderJson } from "./providerJson.js";
import { detailBatchOutputShape, detailOutputShape, detailPackOutputShape, guideOutputShape, reviewOutputShape } from "./providerShapes.js";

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

  async getGuideDetailPack(input: Parameters<AiProvider["getGuideDetailPack"]>[0]) {
    return this.callJson<GuideDetailPack>("guide_detail_pack", {
      ...input,
      variants: [
        { mode: "detail", depth: 1, role: "Gợi ý chi tiết vừa đủ để người dùng tự code." },
        { mode: "more", depth: 2, role: "Gợi ý sâu hơn, ví dụ nhỏ đầy đủ hơn và lưu ý rõ hơn." },
        { mode: "answer", depth: 1, role: "Đáp án tham khảo có code hoàn chỉnh chạy được, khớp mục hướng dẫn." }
      ],
      requirements: [
        "Chỉ tạo chi tiết cho đúng item đang được yêu cầu, không tạo toàn bộ project.",
        "Trả đúng 3 detail object tương ứng detail:1, more:2, answer:1.",
        "Mỗi detail phải có commentSkeleton, tinyExample, practiceTasks và kỹ thuật liên quan.",
        "Detail mode answer phải có completeCode chạy được và liên quan trực tiếp tới item."
      ],
      outputShape: detailPackOutputShape()
    });
  }

  async getGuideDetailPacks(input: Parameters<AiProvider["getGuideDetailPacks"]>[0]) {
    return this.callJson<GuideDetailPackBatch>("guide_detail_pack_all_items", {
      ...input,
      requirements: [
        "Tạo details cho tất cả items trong cùng một response để giữ đồng nhất phong cách, thuật ngữ và thứ tự hướng dẫn.",
        "Mỗi item phải có đúng 3 detail object: detail:1, more:2, answer:1.",
        "Detail mode answer phải có completeCode chạy được và khớp trực tiếp với item đó.",
        "Nếu response quá dài, ưu tiên trả các item đầu tiên đầy đủ và thêm fallbackReason giải thích phần còn thiếu."
      ],
      outputShape: detailBatchOutputShape()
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
