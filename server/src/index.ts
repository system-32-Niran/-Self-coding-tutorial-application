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
        currentCode: z.string().optional()
      })
      .parse(req.body);
    const settings = getSettings();
    const provider = getProvider(settings.provider, [settings.currentProjectPath]);
    const projectContext = settings.currentProjectPath ? await collectProjectContext(settings.currentProjectPath).catch(() => undefined) : undefined;
    const result = await provider.createGuide({ ...body, projectContext, knownSkills: listSkills() });
    const sessionId = insertGuideSession(result.goal, result.detectedStack, result.items, result.title);
    upsertSuggestedSkills(result.suggestedSkills);
    const session = getGuideSession(sessionId);
    res.json(session ?? { id: sessionId, title: result.goal, goal: result.goal, detectedStack: result.detectedStack, items: result.items });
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
