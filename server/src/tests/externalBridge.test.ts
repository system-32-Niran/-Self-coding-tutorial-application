import assert from "node:assert/strict";
import test from "node:test";
import { buildExternalGuidePrompt, parseExternalGuideResponse } from "../externalBridge.js";

test("external bridge prompt includes project context and JSON contract", () => {
  const prompt = buildExternalGuidePrompt({
    target: "codex",
    goal: "Làm app quản lý sinh viên",
    currentFile: "Student.java",
    currentCode: "class Student {}",
    knownSkills: [],
    projectContext: {
      rootName: "Demo",
      fileTree: ["Student.java"],
      files: [{ relativePath: "Student.java", language: "java", contentSample: "class Student {}" }],
      truncated: false
    }
  });

  assert.match(prompt, /manual_bridge_create_guide/);
  assert.match(prompt, /Student\.java/);
  assert.match(prompt, /suggestedSkills/);
});

test("external bridge import parses fenced guide JSON", () => {
  const result = parseExternalGuideResponse(`\`\`\`json
{
  "title": "Student app",
  "goal": "Làm app quản lý sinh viên",
  "detectedStack": ["Java", "OOP"],
  "items": [
    {
      "id": "class-step",
      "title": "Khai báo lớp",
      "summary": "Tạo comment trước khi viết class.",
      "kind": "step",
      "order": 1
    }
  ],
  "suggestedSkills": [
    {
      "name": "Class",
      "category": "OOP",
      "definition": "Bản thiết kế object.",
      "usage": "Dùng để mô hình hóa đối tượng.",
      "example": "class Student {}",
      "pitfalls": "Không ôm quá nhiều trách nhiệm.",
      "practice": "Tạo class Book."
    }
  ]
}
\`\`\``);

  assert.equal(result.title, "Student app");
  assert.equal(result.items[0].id, "class-step");
  assert.equal(result.suggestedSkills[0].name, "Class");
});
