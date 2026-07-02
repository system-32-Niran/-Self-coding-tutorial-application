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

test("external bridge import accepts list fields in skill cards", () => {
  const result = parseExternalGuideResponse(`{
    "title": "Flappy Bird bằng Pygame",
    "goal": "tôi muốn tạo game flappy bird bằng pygame",
    "detectedStack": ["Python", "Pygame"],
    "items": [
      {
        "id": "game-loop",
        "title": "Game loop",
        "summary": "Tạo vòng lặp chính.",
        "kind": "concept",
        "order": 1
      }
    ],
    "suggestedSkills": [
      {
        "name": "Pygame Setup",
        "category": "Python Game Development",
        "definition": "Cài đặt và khởi tạo Pygame.",
        "usage": "Dùng khi bắt đầu game 2D.",
        "example": "pygame.init()",
        "pitfalls": [
          "Quên gọi pygame.init().",
          "Không dùng clock.tick(FPS)."
        ],
        "practice": "Tạo cửa sổ 400x600."
      }
    ]
  }`);

  assert.equal(result.items[0].title, "Game loop");
  assert.equal(result.suggestedSkills[0].pitfalls, "Quên gọi pygame.init().\nKhông dùng clock.tick(FPS).");
});

test("external bridge import keeps full detail cache from manual JSON", () => {
  const result = parseExternalGuideResponse(`{
    "title": "Flappy Bird bằng Pygame",
    "goal": "tôi muốn tạo game flappy bird bằng pygame",
    "detectedStack": ["Python", "Pygame"],
    "items": [
      {
        "id": "game-loop",
        "title": "Game loop",
        "summary": "Tạo vòng lặp game.",
        "kind": "concept",
        "order": 1
      }
    ],
    "details": {
      "game-loop:detail:1": {
        "itemId": "game-loop",
        "mode": "detail",
        "depth": 1,
        "purpose": "Hiểu vòng lặp game.",
        "howToUse": "Tách xử lý event, update và draw.",
        "techniques": ["Game loop"],
        "caution": ["Không vẽ trước khi update state."],
        "commentSkeleton": ["# Game loop"],
        "tinyExample": "while running: pass",
        "practiceTasks": ["Tạo loop giữ cửa sổ mở."]
      },
      "game-loop:more:2": {
        "itemId": "game-loop",
        "mode": "more",
        "depth": 2,
        "purpose": "Thêm clock tick.",
        "howToUse": "Dùng clock.tick(FPS).",
        "techniques": ["FPS"],
        "caution": [],
        "commentSkeleton": ["# FPS"],
        "tinyExample": "clock.tick(60)",
        "practiceTasks": ["In FPS ra console."]
      },
      "game-loop:answer:1": {
        "itemId": "game-loop",
        "mode": "answer",
        "depth": 1,
        "purpose": "Đáp án vòng lặp.",
        "howToUse": "Chạy file Python.",
        "techniques": ["Pygame"],
        "caution": [],
        "commentSkeleton": ["# Answer"],
        "tinyExample": "pygame.init()",
        "practiceTasks": ["Chạy thử."],
        "completeCode": "import pygame\\npygame.init()"
      }
    },
    "suggestedSkills": []
  }`);

  assert.equal(result.details?.["game-loop:detail:1"]?.purpose, "Hiểu vòng lặp game.");
  assert.equal(result.details?.["game-loop:answer:1"]?.completeCode, "import pygame\npygame.init()");
});

test("external bridge import repairs unescaped quotes inside completeCode", () => {
  const result = parseExternalGuideResponse(`{
    "title": "Flappy Bird bằng Pygame",
    "goal": "Tạo game flappy bird bằng pygame",
    "detectedStack": ["Python", "Pygame"],
    "items": [
      {
        "id": "pygame-window-loop",
        "title": "Tạo cửa sổ và game loop",
        "summary": "Tạo cửa sổ Pygame.",
        "kind": "file",
        "order": 1
      }
    ],
    "suggestedSkills": [],
    "details": {
      "pygame-window-loop:answer:1": {
        "itemId": "pygame-window-loop",
        "mode": "answer",
        "depth": 1,
        "purpose": "Code cửa sổ.",
        "howToUse": "Chạy file Python.",
        "techniques": ["Pygame Setup"],
        "caution": [],
        "commentSkeleton": ["# setup"],
        "tinyExample": "",
        "practiceTasks": ["Chạy code."],
        "completeCode": "import pygame\\npygame.display.set_caption("Flappy Bird - Setup")",
        "answerNotes": ["Dấu quote trong code được repair khi import."]
      }
    }
  }`);

  assert.equal(
    result.details?.["pygame-window-loop:answer:1"]?.completeCode,
    'import pygame\npygame.display.set_caption("Flappy Bird - Setup")'
  );
});
