import OpenAI from "openai";
import { buildCommentPreview } from "../fileSystem.js";
import { jsonTask, SYSTEM_PROMPT } from "../prompts.js";
import type { AiProvider, CodeReviewResult, CommentPreview, GuideDetail, GuideDetailPack, GuideDetailPackBatch, GuideSession, SkillCardInput } from "../types.js";
import { parseProviderJson } from "./providerJson.js";
import { detailBatchOutputShape, detailPackOutputShape } from "./providerShapes.js";

export class OpenAiProvider implements AiProvider {
  private client: OpenAI;
  private model: string;

  constructor(apiKey: string, model: string) {
    this.client = new OpenAI({ apiKey });
    this.model = model;
  }

  async createGuide(input: Parameters<AiProvider["createGuide"]>[0]) {
    return this.callJson<Omit<GuideSession, "id"> & { suggestedSkills: SkillCardInput[] }>(
      "create_guide",
      {
        ...input,
        outputShape: {
          goal: "string",
          detectedStack: ["string"],
          items: [
            {
              id: "string",
              title: "string",
              summary: "string",
              kind: "file|feature|concept|step",
              suggestedFile: "optional string",
              order: "number"
            }
          ],
          suggestedSkills: [
            {
              name: "string",
              category: "string",
              definition: "string",
              usage: "string",
              example: "string",
              pitfalls: "string",
              practice: "string"
            }
          ]
        }
      }
    );
  }

  async getGuideDetail(input: Parameters<AiProvider["getGuideDetail"]>[0]) {
    return this.callJson<{ detail: GuideDetail; suggestedSkills: SkillCardInput[] }>(
      "guide_detail",
      {
        ...input,
        outputShape: {
          detail: {
            itemId: "string",
            mode: "detail|more|answer",
            depth: "number",
            purpose: "string",
            howToUse: "string",
            techniques: ["string"],
            caution: ["string"],
            commentSkeleton: ["string"],
            tinyExample: "string",
            practiceTasks: ["string"],
            deeperHints: ["string"],
            completeCode: "optional string; only when mode is answer; complete runnable code aligned with this guide item and goal",
            answerNotes: ["optional string"]
          },
          suggestedSkills: ["SkillCardInput[]"]
        }
      }
    );
  }

  async getGuideDetailPack(input: Parameters<AiProvider["getGuideDetailPack"]>[0]) {
    return this.callJson<GuideDetailPack>(
      "guide_detail_pack",
      {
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
      }
    );
  }

  async getGuideDetailPacks(input: Parameters<AiProvider["getGuideDetailPacks"]>[0]) {
    return this.callJson<GuideDetailPackBatch>(
      "guide_detail_pack_all_items",
      {
        ...input,
        requirements: [
          "Tạo details cho tất cả items trong cùng một response để giữ đồng nhất phong cách, thuật ngữ và thứ tự hướng dẫn.",
          "Mỗi item phải có đúng 3 detail object: detail:1, more:2, answer:1.",
          "Detail mode answer phải có completeCode chạy được và khớp trực tiếp với item đó.",
          "Nếu response quá dài, ưu tiên trả các item đầu tiên đầy đủ và thêm fallbackReason giải thích phần còn thiếu."
        ],
        outputShape: detailBatchOutputShape()
      }
    );
  }

  async analyzeCode(input: Parameters<AiProvider["analyzeCode"]>[0]) {
    return this.callJson<CodeReviewResult>(
      "analyze_code",
      {
        ...input,
        outputShape: {
          warnings: [
            {
              severity: "info|warning|danger",
              title: "string",
              message: "string",
              line: "optional number",
              suggestion: "string"
            }
          ],
          nextSteps: ["string"],
          suggestedSkills: ["SkillCardInput[]"]
        }
      }
    );
  }

  async createCommentPreview(input: Parameters<AiProvider["createCommentPreview"]>[0]): Promise<CommentPreview> {
    const result = await this.callJson<{ guideText: string }>(
      "comment_preview",
      {
        ...input,
        outputShape: {
          guideText: "short Vietnamese comment text only; no full code solution"
        }
      }
    );
    return buildCommentPreview(input.relativePath, input.code, result.guideText);
  }

  private async callJson<T>(taskName: string, payload: unknown): Promise<T> {
    const response = await this.client.responses.create({
      model: this.model,
      input: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: jsonTask(taskName, payload) }
      ],
      text: {
        format: {
          type: "json_object"
        }
      }
    } as never);

    const text = response.output_text;
    if (!text) {
      throw new Error("OpenAI không trả về nội dung");
    }

    return parseProviderJson<T>("OpenAI", text);
  }
}
