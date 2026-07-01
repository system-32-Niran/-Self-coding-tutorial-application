import fs from "node:fs/promises";
import path from "node:path";
import type { CommentPreview, FileNode, ProjectContext, ProjectContextFile } from "./types.js";

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".next", ".cache", "coverage", "data"]);
const MAX_FILE_SIZE = 700_000;
const CONTEXT_FILE_LIMIT = 18;
const CONTEXT_TOTAL_CHAR_LIMIT = 55_000;
const CONTEXT_FILE_CHAR_LIMIT = 4_000;
const CONTEXT_EXTENSIONS = new Set([
  ".java",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
  ".html",
  ".css",
  ".json",
  ".md",
  ".sql",
  ".xml",
  ".yml",
  ".yaml"
]);
const CONTEXT_EXCLUDED_FILES = new Set([".env", ".env.local", "package-lock.json", "pnpm-lock.yaml", "yarn.lock"]);

export async function ensureDirectory(folderPath: string) {
  const resolved = path.resolve(folderPath);
  const stat = await fs.stat(resolved);
  if (!stat.isDirectory()) {
    throw new Error("Đường dẫn không phải folder");
  }
  return resolved;
}

export function safeJoin(root: string, relativePath: string) {
  const resolved = path.resolve(root, relativePath);
  const relation = path.relative(root, resolved);
  if (relation.startsWith("..") || path.isAbsolute(relation)) {
    throw new Error("File nằm ngoài project đang mở");
  }
  return resolved;
}

export async function listProjectFiles(root: string, current = "", depth = 0): Promise<FileNode[]> {
  if (depth > 6) return [];
  const absolute = path.join(root, current);
  const entries = await fs.readdir(absolute, { withFileTypes: true });
  const nodes: FileNode[] = [];

  for (const entry of entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  })) {
    if (entry.name.startsWith(".") && entry.name !== ".env.example") continue;
    const relativePath = path.join(current, entry.name).replaceAll("\\", "/");
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      nodes.push({
        name: entry.name,
        relativePath,
        type: "directory",
        children: await listProjectFiles(root, relativePath, depth + 1)
      });
      continue;
    }

    const stat = await fs.stat(path.join(root, relativePath));
    if (stat.size <= MAX_FILE_SIZE) {
      nodes.push({ name: entry.name, relativePath, type: "file" });
    }
  }

  return nodes;
}

export async function collectProjectContext(root: string): Promise<ProjectContext> {
  const rootName = path.basename(root);
  const allFiles = await collectContextFilePaths(root);
  const prioritized = allFiles
    .filter((relativePath) => isContextCandidate(relativePath))
    .sort((a, b) => contextPriority(a) - contextPriority(b) || a.localeCompare(b))
    .slice(0, CONTEXT_FILE_LIMIT);

  const files: ProjectContextFile[] = [];
  let totalChars = 0;
  let truncated = allFiles.length > prioritized.length;

  for (const relativePath of prioritized) {
    const absolutePath = safeJoin(root, relativePath);
    const stat = await fs.stat(absolutePath);
    if (!stat.isFile() || stat.size > MAX_FILE_SIZE) continue;
    const content = await fs.readFile(absolutePath, "utf8").catch(() => "");
    if (!content.trim()) continue;

    const remaining = CONTEXT_TOTAL_CHAR_LIMIT - totalChars;
    if (remaining <= 0) {
      truncated = true;
      break;
    }

    const limit = Math.min(CONTEXT_FILE_CHAR_LIMIT, remaining);
    const sample = content.slice(0, limit);
    totalChars += sample.length;
    truncated ||= content.length > sample.length;
    files.push({
      relativePath,
      language: languageForContextPath(relativePath),
      contentSample: sample
    });
  }

  return {
    rootName,
    files,
    fileTree: allFiles.slice(0, 120),
    truncated: truncated || allFiles.length > 120
  };
}

export async function readProjectFile(root: string, relativePath: string) {
  const filePath = safeJoin(root, relativePath);
  const stat = await fs.stat(filePath);
  if (!stat.isFile()) throw new Error("Không tìm thấy file");
  if (stat.size > MAX_FILE_SIZE) throw new Error("File quá lớn để mở trong editor");
  return fs.readFile(filePath, "utf8");
}

export async function writeProjectFile(root: string, relativePath: string, content: string) {
  const filePath = safeJoin(root, relativePath);
  await fs.writeFile(filePath, content, "utf8");
}

export async function createProjectEntry(
  root: string,
  parentPath: string | undefined,
  name: string,
  type: "file" | "directory"
): Promise<FileNode> {
  const safeName = validateEntryName(name);
  const parent = safeJoin(root, parentPath ?? "");
  const parentStat = await fs.stat(parent);
  if (!parentStat.isDirectory()) {
    throw new Error("Vị trí tạo mới không phải thư mục");
  }

  const relativePath = path.join(parentPath ?? "", safeName).replaceAll("\\", "/");
  const target = safeJoin(root, relativePath);
  if (type === "directory") {
    await fs.mkdir(target);
    return { name: safeName, relativePath, type, children: [] };
  }

  await fs.writeFile(target, "", { encoding: "utf8", flag: "wx" });
  return { name: safeName, relativePath, type };
}

export async function renameProjectEntry(root: string, relativePath: string, newName: string) {
  if (!relativePath.trim()) {
    throw new Error("Không thể đổi tên thư mục gốc");
  }
  const safeName = validateEntryName(newName);
  const source = safeJoin(root, relativePath);
  await fs.stat(source);

  const parentPath = path.dirname(relativePath).replaceAll("\\", "/");
  const nextRelativePath = path.join(parentPath === "." ? "" : parentPath, safeName).replaceAll("\\", "/");
  const target = safeJoin(root, nextRelativePath);
  await fs.rename(source, target);
  return nextRelativePath;
}

export async function deleteProjectEntry(root: string, relativePath: string) {
  if (!relativePath.trim()) {
    throw new Error("Không thể xóa thư mục gốc");
  }
  const target = safeJoin(root, relativePath);
  const stat = await fs.stat(target);
  await fs.rm(target, { recursive: stat.isDirectory(), force: false });
}

export function buildCommentPreview(relativePath: string, code: string, guideText = ""): CommentPreview {
  const lines = code.split(/\r?\n/);
  const extension = path.extname(relativePath).toLowerCase();
  const prefix = extension === ".html" ? "<!--" : "//";
  const suffix = extension === ".html" ? " -->" : "";
  const commentLines = [
    "Hướng dẫn tự code:",
    ...guideText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8)
  ];
  const comment = commentLines.map((line) => `${prefix} ${line}${suffix}`).join("\n");
  const insertionLine = findInsertionLine(lines, extension);
  const nextLines = [...lines];
  nextLines.splice(insertionLine, 0, comment);

  return {
    relativePath,
    insertionLine: insertionLine + 1,
    comment,
    preview: nextLines.slice(Math.max(0, insertionLine - 4), insertionLine + 8).join("\n")
  };
}

export function applyCommentPreview(code: string, preview: CommentPreview) {
  const lines = code.split(/\r?\n/);
  const insertionIndex = Math.max(0, Math.min(preview.insertionLine - 1, lines.length));
  lines.splice(insertionIndex, 0, preview.comment);
  return lines.join("\n");
}

function validateEntryName(name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed === "." || trimmed === ".." || trimmed.includes("/") || trimmed.includes("\\") || trimmed.includes("\0")) {
    throw new Error("Tên file/thư mục không hợp lệ");
  }
  return trimmed;
}

async function collectContextFilePaths(root: string, current = "", depth = 0): Promise<string[]> {
  if (depth > 6) return [];
  const absolute = path.join(root, current);
  const entries = await fs.readdir(absolute, { withFileTypes: true }).catch(() => []);
  const files: string[] = [];

  for (const entry of entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  })) {
    if (entry.name.startsWith(".") && entry.name !== ".env.example") continue;
    const relativePath = path.join(current, entry.name).replaceAll("\\", "/");
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) {
        files.push(...(await collectContextFilePaths(root, relativePath, depth + 1)));
      }
      continue;
    }
    files.push(relativePath);
  }

  return files;
}

function isContextCandidate(relativePath: string) {
  const fileName = path.basename(relativePath);
  if (CONTEXT_EXCLUDED_FILES.has(fileName)) return false;
  return CONTEXT_EXTENSIONS.has(path.extname(relativePath).toLowerCase());
}

function contextPriority(relativePath: string) {
  const fileName = path.basename(relativePath).toLowerCase();
  if (fileName === "package.json" || fileName === "readme.md") return 0;
  if (/main|app|index|server|route|controller|model|student|manager/i.test(relativePath)) return 1;
  if (path.extname(relativePath).toLowerCase() === ".java") return 2;
  return 3;
}

function languageForContextPath(relativePath: string) {
  const extension = path.extname(relativePath).toLowerCase();
  if (extension === ".java") return "java";
  if (extension === ".tsx" || extension === ".ts") return "typescript";
  if (extension === ".jsx" || extension === ".js") return "javascript";
  if (extension === ".py") return "python";
  if (extension === ".html") return "html";
  if (extension === ".css") return "css";
  if (extension === ".json") return "json";
  if (extension === ".md") return "markdown";
  return extension.replace(".", "") || "text";
}

function findInsertionLine(lines: string[], extension: string) {
  if (extension === ".java") {
    const classLine = lines.findIndex((line) => /\bclass\s+\w+/.test(line));
    return classLine >= 0 ? classLine : 0;
  }
  if (extension === ".tsx" || extension === ".ts" || extension === ".jsx" || extension === ".js") {
    const exportLine = lines.findIndex((line) => /\bexport\s+default\b|\bfunction\s+\w+/.test(line));
    return exportLine >= 0 ? exportLine : 0;
  }
  return 0;
}
