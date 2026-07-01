import fs from "node:fs/promises";
import path from "node:path";
import type { CommentPreview, FileNode } from "./types.js";

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".next", ".cache", "coverage", "data"]);
const MAX_FILE_SIZE = 700_000;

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

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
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
