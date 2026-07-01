import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const GEMINI_KEY_NAMES = ["GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY"];
export const OPENAI_KEY_NAMES = ["OPENAI_API_KEY"];
export const CLAUDE_KEY_NAMES = ["CLAUDE_API_KEY", "ANTHROPIC_API_KEY"];

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

export function loadRuntimeEnv(extraDirs: Array<string | undefined> = []) {
  for (const dir of candidateEnvDirs(extraDirs)) {
    for (const fileName of [".env", ".env.local"]) {
      const envPath = path.join(dir, fileName);
      if (fs.existsSync(envPath)) {
        dotenv.config({ path: envPath, override: false });
      }
    }
  }
}

export function readFirstEnv(names: string[]) {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
}

export function providerKeyStatus(extraDirs: Array<string | undefined> = []) {
  loadRuntimeEnv(extraDirs);
  return {
    openai: Boolean(readFirstEnv(OPENAI_KEY_NAMES)),
    claude: Boolean(readFirstEnv(CLAUDE_KEY_NAMES)),
    gemini: Boolean(readFirstEnv(GEMINI_KEY_NAMES))
  };
}

function candidateEnvDirs(extraDirs: Array<string | undefined>) {
  const dirs = [
    process.cwd(),
    path.resolve(process.cwd(), ".."),
    moduleDir,
    path.resolve(moduleDir, ".."),
    path.resolve(moduleDir, "../.."),
    path.resolve(moduleDir, "../../.."),
    ...extraDirs
  ].filter((dir): dir is string => Boolean(dir));

  return [...new Set(dirs.map((dir) => path.resolve(dir)))];
}
