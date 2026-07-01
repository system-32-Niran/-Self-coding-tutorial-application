import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AppSettings, GuideItem, GuideSession, Skill, SkillCardInput, SkillStatus } from "./types.js";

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

export function insertGuideSession(goal: string, detectedStack: string[], items: GuideItem[]) {
  const result = db.prepare(`
    INSERT INTO guide_sessions (goal, detected_stack_json, outline_json, created_at)
    VALUES (?, ?, ?, ?)
  `).run(goal, JSON.stringify(detectedStack), JSON.stringify(items), new Date().toISOString());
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
    SELECT id, goal, detected_stack_json as detectedStackJson, outline_json as outlineJson, created_at as createdAt
    FROM guide_sessions
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit) as Array<{
    id: number;
    goal: string;
    detectedStackJson: string;
    outlineJson: string;
    createdAt: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    goal: row.goal,
    detectedStack: JSON.parse(row.detectedStackJson) as string[],
    items: JSON.parse(row.outlineJson) as GuideItem[],
    createdAt: row.createdAt
  }));
}

export function getGuideSession(sessionId: number): GuideSession | undefined {
  const session = db.prepare(`
    SELECT id, goal, detected_stack_json as detectedStackJson, created_at as createdAt
    FROM guide_sessions
    WHERE id = ?
  `).get(sessionId) as
    | {
        id: number;
        goal: string;
        detectedStackJson: string;
        createdAt: string;
      }
    | undefined;

  if (!session) return undefined;
  const items = db.prepare(`
    SELECT id, title, summary, kind, suggested_file as suggestedFile, sort_order as "order", status
    FROM guide_items
    WHERE session_id = ?
    ORDER BY sort_order ASC
  `).all(sessionId) as unknown as GuideItem[];

  return {
    id: session.id,
    goal: session.goal,
    detectedStack: JSON.parse(session.detectedStackJson) as string[],
    items,
    createdAt: session.createdAt
  };
}

export function getGuideItem(sessionId: number, itemId: string): GuideItem | undefined {
  const row = db.prepare(`
    SELECT id, title, summary, kind, suggested_file as suggestedFile, sort_order as "order", status
    FROM guide_items
    WHERE session_id = ? AND id = ?
  `).get(sessionId, itemId) as GuideItem | undefined;
  return row;
}

export function saveGuideDetail(sessionId: number, itemId: string, detail: unknown) {
  db.prepare("UPDATE guide_items SET detail_json = ? WHERE session_id = ? AND id = ?").run(
    JSON.stringify(detail),
    sessionId,
    itemId
  );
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
