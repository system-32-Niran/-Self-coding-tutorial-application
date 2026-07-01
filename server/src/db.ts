import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AppSettings, GuideDetail, GuideDetailMode, GuideItem, GuideSession, Skill, SkillCardInput, SkillStatus } from "./types.js";

const dataDir = path.resolve(process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, "app.db"));
db.exec("PRAGMA journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_path TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  last_opened_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guide_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT,
  goal TEXT NOT NULL,
  detected_stack_json TEXT NOT NULL,
  outline_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guide_items (
  id TEXT NOT NULL,
  session_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  kind TEXT NOT NULL,
  suggested_file TEXT,
  sort_order INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo',
  detail_json TEXT,
  PRIMARY KEY (id, session_id)
);

CREATE TABLE IF NOT EXISTS skills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  status TEXT NOT NULL,
  definition TEXT NOT NULL,
  usage TEXT NOT NULL,
  example TEXT NOT NULL,
  pitfalls TEXT NOT NULL,
  practice TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS code_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  relative_path TEXT,
  warnings_json TEXT NOT NULL,
  suggestions_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

ensureColumn("guide_sessions", "title", "TEXT");

const DEFAULT_SETTINGS: AppSettings = {
  provider: "mock",
  autoCheck: false,
  autoCheckDelayMs: 2500,
  guidanceLevel: "adaptive",
  language: "vi"
};

export function getSettings(): AppSettings {
  const rows = db.prepare("SELECT key, value FROM settings").all() as Array<{ key: string; value: string }>;
  const values = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value)]));
  return { ...DEFAULT_SETTINGS, ...values };
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const allowed = new Set(["provider", "autoCheck", "autoCheckDelayMs", "guidanceLevel", "language", "currentProjectPath"]);
  const stmt = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  db.exec("BEGIN");
  try {
    for (const [key, value] of Object.entries(patch)) {
      if (allowed.has(key) && value !== undefined) {
        stmt.run(key, JSON.stringify(value));
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return getSettings();
}

export function upsertProject(folderPath: string) {
  const name = path.basename(folderPath);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO projects (folder_path, name, last_opened_at)
    VALUES (?, ?, ?)
    ON CONFLICT(folder_path) DO UPDATE SET last_opened_at = excluded.last_opened_at
  `).run(folderPath, name, now);
  updateSettings({ currentProjectPath: folderPath });
  return db.prepare("SELECT id, folder_path as folderPath, name FROM projects WHERE folder_path = ?").get(folderPath);
}

export function insertGuideSession(goal: string, detectedStack: string[], items: GuideItem[], title?: string) {
  const result = db.prepare(`
    INSERT INTO guide_sessions (title, goal, detected_stack_json, outline_json, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(title?.trim() || titleFromGoal(goal), goal, JSON.stringify(detectedStack), JSON.stringify(items), new Date().toISOString());
  const sessionId = Number(result.lastInsertRowid);
  const stmt = db.prepare(`
    INSERT INTO guide_items (id, session_id, title, summary, kind, suggested_file, sort_order, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  db.exec("BEGIN");
  try {
    for (const item of items) {
      stmt.run(item.id, sessionId, item.title, item.summary, item.kind, item.suggestedFile ?? null, item.order, item.status ?? "todo");
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return sessionId;
}

export function listGuideSessions(limit = 30): GuideSession[] {
  const rows = db.prepare(`
    SELECT id, title, goal, detected_stack_json as detectedStackJson, outline_json as outlineJson, created_at as createdAt
    FROM guide_sessions
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit) as Array<{
    id: number;
    title: string | null;
    goal: string;
    detectedStackJson: string;
    outlineJson: string;
    createdAt: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    title: row.title ?? titleFromGoal(row.goal),
    goal: row.goal,
    detectedStack: JSON.parse(row.detectedStackJson) as string[],
    items: JSON.parse(row.outlineJson) as GuideItem[],
    createdAt: row.createdAt
  }));
}

export function getGuideSession(sessionId: number): GuideSession | undefined {
  const session = db.prepare(`
    SELECT id, title, goal, detected_stack_json as detectedStackJson, created_at as createdAt
    FROM guide_sessions
    WHERE id = ?
  `).get(sessionId) as
    | {
        id: number;
        title: string | null;
        goal: string;
        detectedStackJson: string;
        createdAt: string;
      }
    | undefined;

  if (!session) return undefined;
  const rows = db.prepare(`
    SELECT id, title, summary, kind, suggested_file as suggestedFile, sort_order as "order", status, detail_json as detailJson
    FROM guide_items
    WHERE session_id = ?
    ORDER BY sort_order ASC
  `).all(sessionId) as unknown as Array<GuideItem & { detailJson?: string | null }>;
  const details: Record<string, GuideDetail> = {};
  const items = rows.map(({ detailJson, ...item }) => {
    Object.assign(details, parseGuideDetailCache(item.id, detailJson));
    return item;
  });

  return {
    id: session.id,
    title: session.title ?? titleFromGoal(session.goal),
    goal: session.goal,
    detectedStack: JSON.parse(session.detectedStackJson) as string[],
    items,
    details,
    createdAt: session.createdAt
  };
}

export function renameGuideSession(sessionId: number, title: string): GuideSession {
  const nextTitle = title.trim();
  if (!nextTitle) throw new Error("Tên phiên không được rỗng");
  const result = db.prepare("UPDATE guide_sessions SET title = ? WHERE id = ?").run(nextTitle, sessionId);
  if (result.changes === 0) throw new Error("Không tìm thấy phiên hướng dẫn");
  const session = getGuideSession(sessionId);
  if (!session) throw new Error("Không tìm thấy phiên hướng dẫn");
  return session;
}

export function deleteGuideSession(sessionId: number) {
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM guide_items WHERE session_id = ?").run(sessionId);
    const result = db.prepare("DELETE FROM guide_sessions WHERE id = ?").run(sessionId);
    if (result.changes === 0) throw new Error("Không tìm thấy phiên hướng dẫn");
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function getGuideItem(sessionId: number, itemId: string): GuideItem | undefined {
  const row = db.prepare(`
    SELECT id, title, summary, kind, suggested_file as suggestedFile, sort_order as "order", status
    FROM guide_items
    WHERE session_id = ? AND id = ?
  `).get(sessionId, itemId) as GuideItem | undefined;
  return row;
}

export function getSavedGuideDetail(
  sessionId: number,
  itemId: string,
  mode: GuideDetailMode = "detail",
  depth = 1
): GuideDetail | undefined {
  const row = db.prepare("SELECT detail_json as detailJson FROM guide_items WHERE session_id = ? AND id = ?").get(sessionId, itemId) as
    | { detailJson?: string | null }
    | undefined;
  const cache = parseGuideDetailCache(itemId, row?.detailJson);
  return cache[guideDetailCacheKey(itemId, mode, depth)];
}

export function saveGuideDetail(
  sessionId: number,
  itemId: string,
  detail: GuideDetail,
  mode: GuideDetailMode = detail.mode ?? "detail",
  depth = detail.depth ?? 1
) {
  const row = db.prepare("SELECT detail_json as detailJson FROM guide_items WHERE session_id = ? AND id = ?").get(sessionId, itemId) as
    | { detailJson?: string | null }
    | undefined;
  const cache = parseGuideDetailCache(itemId, row?.detailJson);
  const key = guideDetailCacheKey(itemId, mode, depth);
  cache[key] = { ...detail, itemId, mode, depth };
  db.prepare("UPDATE guide_items SET detail_json = ? WHERE session_id = ? AND id = ?").run(JSON.stringify(cache), sessionId, itemId);
}

export function listSkills(): Skill[] {
  return db.prepare(`
    SELECT id, name, category, status, definition, usage, example, pitfalls, practice, notes
    FROM skills
    ORDER BY updated_at DESC, name ASC
  `).all() as unknown as Skill[];
}

export function upsertSkill(input: SkillCardInput & { status?: SkillStatus; notes?: string }): Skill {
  const status = input.status ?? "unknown";
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO skills (name, category, status, definition, usage, example, pitfalls, practice, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET
      category = excluded.category,
      status = excluded.status,
      definition = excluded.definition,
      usage = excluded.usage,
      example = excluded.example,
      pitfalls = excluded.pitfalls,
      practice = excluded.practice,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).run(
    input.name,
    input.category,
    status,
    input.definition,
    input.usage,
    input.example,
    input.pitfalls,
    input.practice,
    input.notes ?? "",
    now
  );
  return db.prepare(`
    SELECT id, name, category, status, definition, usage, example, pitfalls, practice, notes
    FROM skills
    WHERE name = ?
  `).get(input.name) as unknown as Skill;
}

export function upsertSuggestedSkills(skills: SkillCardInput[]) {
  for (const skill of skills) {
    const exists = db.prepare("SELECT id FROM skills WHERE name = ?").get(skill.name);
    if (!exists) {
      upsertSkill({ ...skill, status: "unknown" });
    }
  }
}

export function saveCodeReview(relativePath: string | undefined, warnings: unknown, suggestions: unknown) {
  db.prepare(`
    INSERT INTO code_reviews (relative_path, warnings_json, suggestions_json, created_at)
    VALUES (?, ?, ?, ?)
  `).run(relativePath ?? null, JSON.stringify(warnings), JSON.stringify(suggestions), new Date().toISOString());
}

function ensureColumn(table: string, column: string, definition: string) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function titleFromGoal(goal: string) {
  return goal.trim().replace(/\s+/g, " ").slice(0, 80) || "Phiên hướng dẫn";
}

function guideDetailCacheKey(itemId: string, mode: GuideDetailMode = "detail", depth = 1) {
  return `${itemId}:${mode}:${depth}`;
}

function parseGuideDetailCache(itemId: string, value?: string | null): Record<string, GuideDetail> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    if ("purpose" in parsed) {
      const detail = parsed as GuideDetail;
      const mode = detail.mode ?? "detail";
      const depth = detail.depth ?? 1;
      return {
        [guideDetailCacheKey(detail.itemId ?? itemId, mode, depth)]: {
          ...detail,
          itemId: detail.itemId ?? itemId,
          mode,
          depth
        }
      };
    }

    const cache: Record<string, GuideDetail> = {};
    for (const [key, detail] of Object.entries(parsed as Record<string, GuideDetail>)) {
      if (detail && typeof detail === "object" && "purpose" in detail) {
        const mode = detail.mode ?? "detail";
        const depth = detail.depth ?? 1;
        const normalizedKey = key.includes(":") ? key : guideDetailCacheKey(detail.itemId ?? itemId, mode, depth);
        cache[normalizedKey] = {
          ...detail,
          itemId: detail.itemId ?? itemId,
          mode,
          depth
        };
      }
    }
    return cache;
  } catch {
    return {};
  }
}
