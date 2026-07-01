import test from "node:test";
import assert from "node:assert/strict";
import { extractTextByKeys, parseProviderJson } from "../providers/providerJson.js";

test("parseProviderJson accepts fenced JSON", () => {
  const result = parseProviderJson<{ ok: boolean }>("test", "```json\n{\"ok\":true}\n```");
  assert.equal(result.ok, true);
});

test("extractTextByKeys finds nested text fields", () => {
  const result = extractTextByKeys({ steps: [{ content: [{ text: "hello" }, { ignored: "x" }] }] });
  assert.equal(result, "hello");
});
