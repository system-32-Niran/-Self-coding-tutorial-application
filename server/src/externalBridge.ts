import { z } from "zod";
import { jsonTask, SYSTEM_PROMPT } from "./prompts.js";
import { detailPackOutputShape, guideOutputShape } from "./providers/providerShapes.js";
import { parseProviderJson } from "./providers/providerJson.js";
import type { BridgeTarget, GuideDetail, GuideDetailMode, GuideItem, GuideSession, ProjectContext, Skill, SkillCardInput } from "./types.js";

const TARGET_LABELS: Record<BridgeTarget, string> = {
  codex: "Codex",
  claude: "Claude",
  antigravity: "Antigravity",
  chatgpt: "ChatGPT",
  gemini: "Gemini"
};

const textBlockSchema = z
  .preprocess((value) => {
    if (value === undefined || value === null) return "";
    if (Array.isArray(value)) {
      return value
        .map((item) => {
          if (typeof item === "string") return item;
          if (typeof item === "number" || typeof item === "boolean") return String(item);
          return JSON.stringify(item);
        })
        .filter(Boolean)
        .join("\n");
    }
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    return value;
  }, z.string())
  .default("");

const skillSchema = z.object({
  name: z.string().min(1),
  category: z.string().default("General"),
  definition: textBlockSchema,
  usage: textBlockSchema,
  example: textBlockSchema,
  pitfalls: textBlockSchema,
  practice: textBlockSchema
});

const guideItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().default(""),
  kind: z.enum(["file", "feature", "concept", "step"]).default("step"),
  suggestedFile: z.string().optional(),
  order: z.number().int().min(1),
  status: z.enum(["todo", "doing", "done"]).optional()
});

const stringListSchema = z.preprocess((value) => {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value.map((item) => String(item));
  return [String(value)];
}, z.array(z.string()).default([]));

const guideDetailSchema = z.object({
  itemId: z.string().min(1).optional(),
  mode: z.enum(["detail", "more", "answer"]).optional(),
  depth: z.coerce.number().int().min(1).optional(),
  purpose: textBlockSchema,
  howToUse: textBlockSchema,
  techniques: stringListSchema,
  caution: stringListSchema,
  commentSkeleton: stringListSchema,
  tinyExample: textBlockSchema,
  practiceTasks: stringListSchema,
  deeperHints: stringListSchema.optional(),
  completeCode: textBlockSchema.optional(),
  answerNotes: stringListSchema.optional()
});

const externalGuideSchema = z.object({
  title: z.string().optional(),
  goal: z.string().min(1),
  detectedStack: z.array(z.string()).default([]),
  items: z.array(guideItemSchema).min(1),
  suggestedSkills: z.array(skillSchema).default([]),
  details: z.unknown().optional(),
  packs: z.unknown().optional(),
  detailPacks: z.unknown().optional(),
  fallbackReason: z.string().optional()
});

export function buildExternalGuidePrompt(input: {
  target: BridgeTarget;
  goal: string;
  currentFile?: string;
  currentCode?: string;
  projectContext?: ProjectContext;
  knownSkills: Skill[];
}) {
  const targetName = TARGET_LABELS[input.target];
  return [
    `Bạn đang được dùng như External Assistant cho app Self Code Guide qua ${targetName}.`,
    "Hãy đọc dữ liệu project bên dưới và trả về JSON thuần để app import lại.",
    "Không trả markdown, không bọc code fence, không giải thích ngoài JSON.",
    "",
    SYSTEM_PROMPT,
    "",
    jsonTask("manual_bridge_create_guide", {
      goal: input.goal,
      currentFile: input.currentFile,
      currentCode: input.currentCode,
      projectContext: input.projectContext,
      knownSkills: input.knownSkills.map((skill) => ({
        name: skill.name,
        category: skill.category,
        status: skill.status,
        definition: skill.definition
      })),
      requirements: [
        "Tạo outline tổng quát trước, không viết project hoàn chỉnh.",
        "Sau outline, tạo luôn details cho tất cả items trong cùng một JSON để giữ đồng nhất.",
        "Mỗi item phải có 3 detail: detail:1, more:2, answer:1.",
        "Lưu details trong object details với key dạng itemId:mode:depth, ví dụ game-loop:detail:1.",
        "Detail mode answer phải có completeCode chạy được và khớp item tương ứng.",
        "Dựa vào projectContext để phát hiện kỹ thuật/framework/cấu trúc đang có và thêm vào suggestedSkills.",
        "Mỗi suggestedSkill phải có definition, usage, example, pitfalls, practice.",
        "Với Java/OOP, item hướng dẫn phải bắt đầu bằng comment như Khai báo lớp, Khai báo thuộc tính, Constructor, Getter, Setter khi phù hợp."
      ],
      outputShape: {
        ...guideOutputShape(),
        title: "optional short session title",
        details: {
          "itemId:detail:1": detailPackOutputShape().details[0],
          "itemId:more:2": detailPackOutputShape().details[0],
          "itemId:answer:1": detailPackOutputShape().details[0]
        },
        fallbackReason: "optional string if an external chat cannot fit all details"
      }
    })
  ].join("\n");
}

export function parseExternalGuideResponse(text: string): Omit<GuideSession, "id"> & { suggestedSkills: SkillCardInput[] } {
  const parsed = parseProviderJson<unknown>("Manual Bridge", text);
  const result = externalGuideSchema.parse(parsed);
  const items = result.items
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((item, index): GuideItem => ({
      ...item,
      id: item.id.trim(),
      title: item.title.trim(),
      summary: item.summary.trim(),
      order: item.order || index + 1
    }));

  return {
    title: result.title,
    goal: result.goal,
    detectedStack: result.detectedStack,
    items,
    details: normalizeImportedDetails(result, items),
    suggestedSkills: result.suggestedSkills
  };
}

function normalizeImportedDetails(parsed: z.infer<typeof externalGuideSchema>, items: GuideItem[]) {
  const details: Record<string, GuideDetail> = {};
  const validItemIds = new Set(items.map((item) => item.id));

  function addDetail(input: unknown, fallbackItemId?: string, fallbackMode?: GuideDetailMode, fallbackDepth?: number) {
    const result = guideDetailSchema.safeParse(input);
    if (!result.success) return;
    const itemId = result.data.itemId || fallbackItemId;
    if (!itemId || !validItemIds.has(itemId)) return;
    const mode = result.data.mode ?? fallbackMode ?? "detail";
    const depth = result.data.depth ?? fallbackDepth ?? (mode === "more" ? 2 : 1);
    details[detailKey(itemId, mode, depth)] = {
      ...result.data,
      itemId,
      mode,
      depth
    };
  }

  function readDetailsObject(value: unknown) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const detail of value) addDetail(detail);
      return;
    }

    for (const [key, detail] of Object.entries(value as Record<string, unknown>)) {
      const parsedKey = parseDetailKey(key);
      if (detail && typeof detail === "object" && "details" in detail) {
        readPacks([detail]);
      } else {
        addDetail(detail, parsedKey?.itemId, parsedKey?.mode, parsedKey?.depth);
      }
    }
  }

  function readPacks(value: unknown) {
    if (!Array.isArray(value)) return;
    for (const pack of value) {
      if (!pack || typeof pack !== "object") continue;
      const itemId = String((pack as { itemId?: unknown }).itemId ?? "");
      const packDetails = (pack as { details?: unknown }).details;
      if (!Array.isArray(packDetails)) continue;
      for (const detail of packDetails) addDetail(detail, itemId);
    }
  }

  readDetailsObject(parsed.details);
  readPacks(parsed.packs);
  readPacks(parsed.detailPacks);
  return details;
}

function detailKey(itemId: string, mode: GuideDetailMode, depth: number) {
  return `${itemId}:${mode}:${depth}`;
}

function parseDetailKey(key: string): { itemId: string; mode: GuideDetailMode; depth: number } | undefined {
  const parts = key.split(":");
  if (parts.length !== 3) return undefined;
  const [itemId, mode, depthText] = parts;
  if (mode !== "detail" && mode !== "more" && mode !== "answer") return undefined;
  const depth = Number(depthText);
  if (!Number.isInteger(depth) || depth < 1) return undefined;
  return { itemId, mode, depth };
}
