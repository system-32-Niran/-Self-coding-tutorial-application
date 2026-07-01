import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteGuideSession,
  getGuideSession,
  getSavedGuideDetail,
  insertGuideSession,
  saveGuideDetail
} from "../db.js";
import type { GuideDetail, GuideItem } from "../types.js";

test("guide detail cache keeps separate modes and reloads with session", () => {
  const item: GuideItem = {
    id: `cache-item-${Date.now()}`,
    title: "Cache item",
    summary: "Test cache",
    kind: "step",
    order: 1
  };
  const sessionId = insertGuideSession("Cache detail test", ["Test"], [item]);

  try {
    const detail: GuideDetail = {
      itemId: item.id,
      mode: "detail",
      depth: 1,
      purpose: "Detail purpose",
      howToUse: "Detail use",
      techniques: ["Cache"],
      caution: [],
      commentSkeleton: [],
      tinyExample: "detail",
      practiceTasks: []
    };
    const deeper: GuideDetail = {
      ...detail,
      mode: "more",
      depth: 2,
      purpose: "More purpose",
      tinyExample: "more"
    };

    saveGuideDetail(sessionId, item.id, detail, "detail", 1);
    saveGuideDetail(sessionId, item.id, deeper, "more", 2);

    assert.equal(getSavedGuideDetail(sessionId, item.id, "detail", 1)?.purpose, "Detail purpose");
    assert.equal(getSavedGuideDetail(sessionId, item.id, "more", 2)?.purpose, "More purpose");
    assert.equal(getGuideSession(sessionId)?.details?.[`${item.id}:more:2`]?.tinyExample, "more");
  } finally {
    deleteGuideSession(sessionId);
  }
});
