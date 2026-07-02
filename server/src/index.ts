import cors from "cors";
import express from "express";
import { z } from "zod";
import { buildExternalGuidePrompt, parseExternalGuideResponse } from "./externalBridge.js";
import {
  deleteGuideSession,
  getGuideItem,
  getGuideSession,
  getSavedGuideDetail,
  getSettings,
  insertGuideSession,
  listGuideSessions,
  renameGuideSession,
  listSkills,
  saveCodeReview,
  saveGuideDetail,
  updateSettings,
  upsertProject,
  upsertSkill,
  upsertSuggestedSkills
} from "./db.js";
import { loadRuntimeEnv, providerKeyStatus } from "./env.js";
import {
  applyCommentPreview,
  buildCommentPreview,
  collectProjectContext,
  createProjectEntry,
  deleteProjectEntry,
  ensureDirectory,
  listProjectFiles,
  readProjectFile,
  renameProjectEntry,
  writeProjectFile
} from "./fileSystem.js";
import { analyzeLocally } from "./localAnalyzer.js";
import { getProvider } from "./providers/index.js";
import type { GuideDetail, GuideDetailGeneration, GuideDetailMode, GuideDetailPackBatch, GuideDetailStrategy, GuideItem, SkillCardInput } from "./types.js";

loadRuntimeEnv();

const app = express();
const port = Number(process.env.PORT ?? 8787);

app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173" }));
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/settings", (_req, res) => {
  res.json(getSettings());
});

app.get("/api/providers/status", (_req, res) => {
  const settings = getSettings();
  res.json({
    provider: settings.provider,
    keys: providerKeyStatus([settings.currentProjectPath])
  });
});

app.post("/api/settings", (req, res) => {
  const schema = z.object({
    provider: z.enum(["mock", "openai", "claude", "gemini"]).optional(),
    autoCheck: z.boolean().optional(),
    autoCheckDelayMs: z.number().min(500).max(10000).optional(),
    guidanceLevel: z.enum(["overview", "adaptive", "detailed"]).optional(),
    language: z.enum(["vi", "en"]).optional(),
    currentProjectPath: z.string().optional()
  });
  const patch = schema.parse(req.body);
  res.json(updateSettings(patch));
});

app.post("/api/projects/open", async (req, res, next) => {
  try {
    const { folderPath } = z.object({ folderPath: z.string().min(1) }).parse(req.body);
    const resolved = await ensureDirectory(folderPath);
    const project = upsertProject(resolved) as { id: number; folderPath: string; name: string };
    res.json({ projectId: project.id, folderPath: project.folderPath, name: project.name });
  } catch (error) {
    next(error);
  }
});

app.get("/api/files", async (_req, res, next) => {
  try {
    const root = requireProjectRoot();
    res.json({ files: await listProjectFiles(root) });
  } catch (error) {
    next(error);
  }
});

app.get("/api/files/content", async (req, res, next) => {
  try {
    const root = requireProjectRoot();
    const relativePath = z.string().min(1).parse(req.query.path);
    const content = await readProjectFile(root, relativePath);
    res.json({ relativePath, content, language: languageForPath(relativePath) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/files/save", async (req, res, next) => {
  try {
    const root = requireProjectRoot();
    const { relativePath, content } = z.object({ relativePath: z.string().min(1), content: z.string() }).parse(req.body);
    await writeProjectFile(root, relativePath, content);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.post("/api/files/create", async (req, res, next) => {
  try {
    const root = requireProjectRoot();
    const body = z
      .object({
        parentPath: z.string().optional(),
        name: z.string().min(1),
        type: z.enum(["file", "directory"])
      })
      .parse(req.body);
    const entry = await createProjectEntry(root, body.parentPath, body.name, body.type);
    res.json({ ok: true, entry });
  } catch (error) {
    next(error);
  }
});

app.post("/api/files/rename", async (req, res, next) => {
  try {
    const root = requireProjectRoot();
    const body = z.object({ relativePath: z.string().min(1), newName: z.string().min(1) }).parse(req.body);
    const relativePath = await renameProjectEntry(root, body.relativePath, body.newName);
    res.json({ ok: true, relativePath });
  } catch (error) {
    next(error);
  }
});

app.post("/api/files/delete", async (req, res, next) => {
  try {
    const root = requireProjectRoot();
    const body = z.object({ relativePath: z.string().min(1) }).parse(req.body);
    await deleteProjectEntry(root, body.relativePath);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.post("/api/files/comment-preview", async (req, res, next) => {
  try {
    const root = requireProjectRoot();
    const body = z
      .object({
        relativePath: z.string().min(1),
        goal: z.string().optional(),
        selectedText: z.string().optional(),
        guideText: z.string().optional()
      })
      .parse(req.body);
    const code = await readProjectFile(root, body.relativePath);
    const settings = getSettings();
    const provider = settings.provider === "mock" ? undefined : getProvider(settings.provider, [settings.currentProjectPath]);
    const preview = provider
      ? await provider.createCommentPreview({ ...body, code })
      : buildCommentPreview(body.relativePath, code, body.guideText ?? body.goal);
    res.json(preview);
  } catch (error) {
    next(error);
  }
});

app.post("/api/files/apply-comment", async (req, res, next) => {
  try {
    const root = requireProjectRoot();
    const preview = z
      .object({
        relativePath: z.string().min(1),
        insertionLine: z.number().min(1),
        comment: z.string().min(1),
        preview: z.string()
      })
      .parse(req.body);
    const code = await readProjectFile(root, preview.relativePath);
    const content = applyCommentPreview(code, preview);
    await writeProjectFile(root, preview.relativePath, content);
    res.json({ ok: true, content });
  } catch (error) {
    next(error);
  }
});

app.get("/api/guides/sessions", (_req, res) => {
  res.json({ sessions: listGuideSessions() });
});

app.get("/api/guides/sessions/:id", (req, res, next) => {
  try {
    const sessionId = z.coerce.number().int().positive().parse(req.params.id);
    const session = getGuideSession(sessionId);
    if (!session) throw new Error("Không tìm thấy phiên hướng dẫn");
    res.json(session);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/guides/sessions/:id", (req, res, next) => {
  try {
    const sessionId = z.coerce.number().int().positive().parse(req.params.id);
    const { title } = z.object({ title: z.string().min(1).max(120) }).parse(req.body);
    res.json(renameGuideSession(sessionId, title));
  } catch (error) {
    next(error);
  }
});

app.delete("/api/guides/sessions/:id", (req, res, next) => {
  try {
    const sessionId = z.coerce.number().int().positive().parse(req.params.id);
    deleteGuideSession(sessionId);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.post("/api/guides/create", async (req, res, next) => {
  try {
    const body = z
      .object({
        goal: z.string().min(1),
        currentFile: z.string().optional(),
        currentCode: z.string().optional(),
        detailStrategy: z.enum(["outline", "all"]).default("outline")
      })
      .parse(req.body);
    const settings = getSettings();
    const provider = getProvider(settings.provider, [settings.currentProjectPath]);
    const projectContext = settings.currentProjectPath ? await collectProjectContext(settings.currentProjectPath).catch(() => undefined) : undefined;
    const knownSkills = listSkills();
    const result = await provider.createGuide({ ...body, projectContext, knownSkills });
    const sessionId = insertGuideSession(result.goal, result.detectedStack, result.items, result.title);
    upsertSuggestedSkills(result.suggestedSkills);
    let detailGeneration: GuideDetailGeneration = {
      strategy: body.detailStrategy,
      status: "outline-only",
      message: "Đã tạo outline. Chi tiết sẽ được tạo khi bạn mở từng mục."
    };

    if (body.detailStrategy === "all") {
      try {
        const batch = await provider.getGuideDetailPacks({
          goal: result.goal,
          items: result.items,
          currentCode: body.currentCode,
          knownSkills
        });
        const saved = saveDetailBatch(sessionId, result.items, batch);
        const total = result.items.length;
        detailGeneration = {
          strategy: "all",
          status: saved.savedItemIds.length === total ? "complete" : saved.savedItemIds.length > 0 ? "partial" : "fallback",
          message:
            saved.savedItemIds.length === total
              ? `Đã tạo sẵn toàn bộ chi tiết cho ${total} mục.`
              : saved.savedItemIds.length > 0
                ? `Đã tạo sẵn ${saved.savedItemIds.length}/${total} mục. Phần còn lại có thể tạo từng mục để tránh vượt token.`
                : "Không tạo được chi tiết hàng loạt. App đã lưu outline để bạn tạo từng mục sau."
        };
        if (batch.fallbackReason) {
          detailGeneration.message += ` Lý do AI trả về: ${batch.fallbackReason}`;
        }
      } catch (error) {
        detailGeneration = {
          strategy: "all",
          status: "fallback",
          message: `Không tạo được chi tiết hàng loạt, có thể do giới hạn token/output. App đã lưu outline để bạn tạo từng mục sau. ${
            error instanceof Error ? error.message : ""
          }`.trim()
        };
      }
    }

    const session = getGuideSession(sessionId);
    res.json({
      ...(session ?? { id: sessionId, title: result.goal, goal: result.goal, detectedStack: result.detectedStack, items: result.items }),
      detailGeneration
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/bridge/guide-prompt", async (req, res, next) => {
  try {
    const body = z
      .object({
        target: z.enum(["codex", "claude", "antigravity", "chatgpt", "gemini"]),
        goal: z.string().min(1),
        currentFile: z.string().optional(),
        currentCode: z.string().optional()
      })
      .parse(req.body);
    const settings = getSettings();
    const projectContext = settings.currentProjectPath ? await collectProjectContext(settings.currentProjectPath).catch(() => undefined) : undefined;
    const prompt = buildExternalGuidePrompt({
      ...body,
      projectContext,
      knownSkills: listSkills()
    });
    res.json({ prompt });
  } catch (error) {
    next(error);
  }
});

app.post("/api/bridge/import-guide", (req, res, next) => {
  try {
    const { responseText } = z.object({ responseText: z.string().min(1) }).parse(req.body);
    const result = parseExternalGuideResponse(responseText);
    const sessionId = insertGuideSession(result.goal, result.detectedStack, result.items, result.title);
    saveDetailsRecord(sessionId, result.details);
    upsertSuggestedSkills(result.suggestedSkills);
    const session = getGuideSession(sessionId);
    res.json(session ?? { id: sessionId, title: result.title ?? result.goal, goal: result.goal, detectedStack: result.detectedStack, items: result.items });
  } catch (error) {
    next(error);
  }
});

app.post("/api/guides/detail", async (req, res, next) => {
  try {
    const body = z
      .object({
        sessionId: z.number(),
        itemId: z.string().min(1),
        goal: z.string().min(1),
        currentCode: z.string().optional(),
        depth: z.number().int().min(1).max(6).optional(),
        mode: z.enum(["detail", "more", "answer"]).optional()
      })
      .parse(req.body);
    const item = getGuideItem(body.sessionId, body.itemId);
    if (!item) throw new Error("Không tìm thấy guide item");
    const mode = body.mode ?? "detail";
    const depth = body.depth ?? 1;
    const savedDetail = getSavedGuideDetail(body.sessionId, body.itemId, mode, depth);
    if (savedDetail) {
      res.json(savedDetail);
      return;
    }
    const settings = getSettings();
    const provider = getProvider(settings.provider, [settings.currentProjectPath]);
    const result = await provider.getGuideDetail({
      goal: body.goal,
      item,
      currentCode: body.currentCode,
      knownSkills: listSkills(),
      depth,
      mode
    });
    saveGuideDetail(body.sessionId, body.itemId, result.detail, mode, depth);
    upsertSuggestedSkills(result.suggestedSkills);
    res.json(result.detail);
  } catch (error) {
    next(error);
  }
});

app.post("/api/guides/detail-pack", async (req, res, next) => {
  try {
    const body = z
      .object({
        sessionId: z.number(),
        itemId: z.string().min(1),
        goal: z.string().min(1),
        currentCode: z.string().optional()
      })
      .parse(req.body);
    const item = getGuideItem(body.sessionId, body.itemId);
    if (!item) throw new Error("Không tìm thấy guide item");

    const variants: Array<{ mode: GuideDetailMode; depth: number }> = [
      { mode: "detail", depth: 1 },
      { mode: "more", depth: 2 },
      { mode: "answer", depth: 1 }
    ];
    const cached: Record<string, GuideDetail> = {};
    for (const variant of variants) {
      const saved = getSavedGuideDetail(body.sessionId, body.itemId, variant.mode, variant.depth);
      if (saved) cached[guideDetailCacheKey(body.itemId, variant.mode, variant.depth)] = saved;
    }

    if (Object.keys(cached).length === variants.length) {
      res.json({ details: cached });
      return;
    }

    const settings = getSettings();
    const provider = getProvider(settings.provider, [settings.currentProjectPath]);
    const session = getGuideSession(body.sessionId);
    const result = await provider.getGuideDetailPack({
      goal: body.goal,
      item,
      outlineItems: session?.items,
      currentCode: body.currentCode,
      knownSkills: listSkills()
    });
    const packed = normalizeDetailPack(body.itemId, result.details);
    for (const [key, detail] of Object.entries(packed)) {
      saveGuideDetail(body.sessionId, body.itemId, detail, detail.mode ?? "detail", detail.depth ?? 1);
      cached[key] = detail;
    }
    upsertSuggestedSkills(result.suggestedSkills);
    res.json({ details: cached });
  } catch (error) {
    next(error);
  }
});

app.post("/api/analyze/code", async (req, res, next) => {
  try {
    const body = z
      .object({
        relativePath: z.string().optional(),
        code: z.string(),
        goal: z.string().optional(),
        deep: z.boolean().optional()
      })
      .parse(req.body);
    const localResult = analyzeLocally(body);
    const settings = getSettings();
    const result = body.deep
      ? await getProvider(settings.provider, [settings.currentProjectPath]).analyzeCode({ ...body, localResult, knownSkills: listSkills() })
      : localResult;
    saveCodeReview(body.relativePath, result.warnings, result.nextSteps);
    upsertSuggestedSkills(result.suggestedSkills);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.get("/api/skills", (_req, res) => {
  res.json({ skills: listSkills() });
});

app.post("/api/skills", (req, res) => {
  const body = z
    .object({
      name: z.string().min(1),
      category: z.string().default("General"),
      status: z.enum(["known", "learning", "unknown"]).optional(),
      definition: z.string().default(""),
      usage: z.string().default(""),
      example: z.string().default(""),
      pitfalls: z.string().default(""),
      practice: z.string().default(""),
      notes: z.string().default("")
    })
    .parse(req.body);
  res.json({ skill: upsertSkill(body) });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = error instanceof Error ? error.message : "Có lỗi xảy ra";
  res.status(400).json({ error: message });
});

app.listen(port, "127.0.0.1", () => {
  console.log(`Self Code Guide API listening on http://127.0.0.1:${port}`);
});

function requireProjectRoot() {
  const root = getSettings().currentProjectPath;
  if (!root) throw new Error("Bạn cần mở project trước");
  return root;
}

function languageForPath(relativePath: string) {
  if (relativePath.endsWith(".java")) return "java";
  if (relativePath.endsWith(".tsx") || relativePath.endsWith(".ts")) return "typescript";
  if (relativePath.endsWith(".jsx") || relativePath.endsWith(".js")) return "javascript";
  if (relativePath.endsWith(".py")) return "python";
  if (relativePath.endsWith(".html")) return "html";
  if (relativePath.endsWith(".css")) return "css";
  if (relativePath.endsWith(".json")) return "json";
  if (relativePath.endsWith(".md")) return "markdown";
  return "plaintext";
}

function guideDetailCacheKey(itemId: string, mode: GuideDetailMode = "detail", depth = 1) {
  return `${itemId}:${mode}:${depth}`;
}

function normalizeDetailPack(itemId: string, details: GuideDetail[]) {
  const variants: Array<{ mode: GuideDetailMode; depth: number }> = [
    { mode: "detail", depth: 1 },
    { mode: "more", depth: 2 },
    { mode: "answer", depth: 1 }
  ];
  const normalized: Record<string, GuideDetail> = {};
  for (const [index, input] of details.entries()) {
    const fallback = variants[index] ?? variants[0];
    const mode = input.mode === "detail" || input.mode === "more" || input.mode === "answer" ? input.mode : fallback.mode;
    const depth = mode === "more" ? 2 : 1;
    normalized[guideDetailCacheKey(itemId, mode, depth)] = {
      ...input,
      itemId,
      mode,
      depth
    };
  }

  for (const variant of variants) {
    const key = guideDetailCacheKey(itemId, variant.mode, variant.depth);
    if (!normalized[key]) {
      throw new Error(`AI chưa trả đủ gói chi tiết: thiếu ${variant.mode}:${variant.depth}`);
    }
  }
  return normalized;
}

function saveDetailBatch(sessionId: number, items: GuideItem[], batch: GuideDetailPackBatch) {
  const itemIds = new Set(items.map((item) => item.id));
  const savedItemIds: string[] = [];
  const skills: SkillCardInput[] = [...batch.suggestedSkills];

  for (const pack of batch.packs) {
    if (!itemIds.has(pack.itemId)) continue;
    try {
      const details = normalizeDetailPack(pack.itemId, pack.details);
      for (const detail of Object.values(details)) {
        saveGuideDetail(sessionId, pack.itemId, detail, detail.mode ?? "detail", detail.depth ?? 1);
      }
      savedItemIds.push(pack.itemId);
      if (pack.suggestedSkills?.length) skills.push(...pack.suggestedSkills);
    } catch {
      continue;
    }
  }

  if (skills.length) upsertSuggestedSkills(dedupeSkills(skills));
  return { savedItemIds };
}

function saveDetailsRecord(sessionId: number, details?: Record<string, GuideDetail>) {
  if (!details) return;
  for (const detail of Object.values(details)) {
    saveGuideDetail(sessionId, detail.itemId, detail, detail.mode ?? "detail", detail.depth ?? 1);
  }
}

function dedupeSkills(skills: SkillCardInput[]) {
  const byName = new Map<string, SkillCardInput>();
  for (const skill of skills) {
    const key = skill.name.trim().toLowerCase();
    if (key && !byName.has(key)) byName.set(key, skill);
  }
  return [...byName.values()];
}
