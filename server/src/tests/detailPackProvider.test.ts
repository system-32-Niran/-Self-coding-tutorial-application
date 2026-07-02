import assert from "node:assert/strict";
import test from "node:test";
import { MockProvider } from "../providers/mockProvider.js";
import type { GuideItem } from "../types.js";

test("mock provider creates a full guide detail pack for one item", async () => {
  const provider = new MockProvider();
  const item: GuideItem = {
    id: "game-loop",
    title: "Game loop",
    summary: "Tạo vòng lặp game.",
    kind: "concept",
    order: 1
  };

  const result = await provider.getGuideDetailPack({
    goal: "tôi muốn tạo game flappy bird bằng pygame",
    item,
    knownSkills: []
  });

  assert.equal(result.details.length, 3);
  assert.deepEqual(
    result.details.map((detail) => `${detail.mode}:${detail.depth}`),
    ["detail:1", "more:2", "answer:1"]
  );
  assert.ok(result.details.find((detail) => detail.mode === "answer")?.completeCode);
  assert.ok(result.suggestedSkills.length > 0);
});

test("mock provider creates full detail packs for all guide items", async () => {
  const provider = new MockProvider();
  const items: GuideItem[] = [
    {
      id: "project-shape",
      title: "Xác định cấu trúc project",
      summary: "Chia project thành các phần chính.",
      kind: "step",
      order: 1
    },
    {
      id: "game-loop",
      title: "Game loop",
      summary: "Tạo vòng lặp game.",
      kind: "concept",
      order: 2
    }
  ];

  const result = await provider.getGuideDetailPacks({
    goal: "tôi muốn tạo game flappy bird bằng pygame",
    items,
    knownSkills: []
  });

  assert.equal(result.packs.length, 2);
  for (const pack of result.packs) {
    assert.equal(pack.details.length, 3);
    assert.deepEqual(
      pack.details.map((detail) => `${detail.mode}:${detail.depth}`),
      ["detail:1", "more:2", "answer:1"]
    );
  }
  assert.ok(result.suggestedSkills.length > 0);
});
