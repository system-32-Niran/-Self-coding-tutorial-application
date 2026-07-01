import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { buildCommentPreview, safeJoin } from "../fileSystem.js";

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
