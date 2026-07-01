import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { providerKeyStatus } from "../env.js";
import { getProvider } from "../providers/index.js";
import { GeminiProvider } from "../providers/geminiProvider.js";

test("loads Gemini key from an opened project .env directory", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "self-code-guide-env-"));
  const oldGemini = process.env.GEMINI_API_KEY;
  const oldGoogle = process.env.GOOGLE_API_KEY;
  const oldGoogleGenAi = process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  try {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    fs.writeFileSync(path.join(tempDir, ".env"), "GEMINI_API_KEY=fake-test-key\n", "utf8");

    assert.equal(providerKeyStatus([tempDir]).gemini, true);
    assert.equal(getProvider("gemini", [tempDir]) instanceof GeminiProvider, true);
  } finally {
    restoreEnv("GEMINI_API_KEY", oldGemini);
    restoreEnv("GOOGLE_API_KEY", oldGoogle);
    restoreEnv("GOOGLE_GENERATIVE_AI_API_KEY", oldGoogleGenAi);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}
