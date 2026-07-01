import { z } from "zod";
import { jsonTask, SYSTEM_PROMPT } from "./prompts.js";
import { guideOutputShape } from "./providers/providerShapes.js";
import { parseProviderJson } from "./providers/providerJson.js";
import type { BridgeTarget, GuideItem, GuideSession, ProjectContext, Skill, SkillCardInput } from "./types.js";

const TARGET_LABELS: Record<BridgeTarget, string> = {
  codex: "Codex",
  claude: "Claude",
  antigravity: "Antigravity",
  chatgpt: "ChatGPT",
  gemini: "Gemini"
};

const skillSchema = z.object({
  name: z.string().min(1),
  category: z.string().default("General"),
  definition: z.string().default(""),
  usage: z.string().default(""),
  example: z.string().default(""),
  pitfalls: z.string().default(""),
  practice: z.string().default("")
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

const externalGuideSchema = z.object({
  title: z.string().optional(),
  goal: z.string().min(1),
  detectedStack: z.array(z.string()).default([]),
  items: z.array(guideItemSchema).min(1),
  suggestedSkills: z.array(skillSchema).default([])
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
        "Dựa vào projectContext để phát hiện kỹ thuật/framework/cấu trúc đang có và thêm vào suggestedSkills.",
        "Mỗi suggestedSkill phải có definition, usage, example, pitfalls, practice.",
        "Với Java/OOP, item hướng dẫn phải bắt đầu bằng comment như Khai báo lớp, Khai báo thuộc tính, Constructor, Getter, Setter khi phù hợp."
      ],
      outputShape: {
        ...guideOutputShape(),
        title: "optional short session title"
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
    suggestedSkills: result.suggestedSkills
  };
}
