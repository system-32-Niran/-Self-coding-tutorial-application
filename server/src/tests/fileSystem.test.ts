import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  buildCommentPreview,
  createProjectEntry,
  deleteProjectEntry,
  renameProjectEntry,
  safeJoin
} from "../fileSystem.js";

test("safeJoin rejects paths outside root", () => {
  const root = path.resolve("demo-root");
  assert.throws(() => safeJoin(root, "../secret.txt"), /ngoài project/);
});

test("comment preview creates Java guidance before class", () => {
  const preview = buildCommentPreview(
    "Student.java",
    "public class Student {\n}",
    "Khai báo lớp\nHàm khởi tạo Constructor"
  );

  assert.equal(preview.insertionLine, 1);
  assert.match(preview.comment, /Khai báo lớp/);
});

test("project entry CRUD stays inside the opened root", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "self-code-guide-fs-"));
  try {
    const folder = await createProjectEntry(root, undefined, "src", "directory");
    const file = await createProjectEntry(root, folder.relativePath, "Main.java", "file");

    assert.equal(folder.relativePath, "src");
    assert.equal(file.relativePath, "src/Main.java");

    const renamed = await renameProjectEntry(root, file.relativePath, "StudentApp.java");
    assert.equal(renamed, "src/StudentApp.java");
    assert.equal(await fs.readFile(path.join(root, renamed), "utf8"), "");

    await assert.rejects(() => createProjectEntry(root, "src", "../bad.java", "file"), /không hợp lệ/);

    await deleteProjectEntry(root, renamed);
    await assert.rejects(() => fs.stat(path.join(root, renamed)));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
