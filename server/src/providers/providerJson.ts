export function parseProviderJson<T>(providerName: string, text: string): T {
  const trimmed = stripCodeFence(text.trim());

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as T;
      } catch {
        // Fall through to the clearer provider-specific error below.
      }
    }
  }

  throw new Error(`Khong doc duoc JSON tu ${providerName} provider`);
}

export function extractTextByKeys(value: unknown, keys = new Set(["text", "output_text", "outputText"])) {
  const parts: string[] = [];

  function walk(current: unknown) {
    if (!current) return;
    if (typeof current === "string") return;
    if (Array.isArray(current)) {
      for (const item of current) walk(item);
      return;
    }
    if (typeof current !== "object") return;

    for (const [key, nested] of Object.entries(current as Record<string, unknown>)) {
      if (keys.has(key) && typeof nested === "string") {
        parts.push(nested);
      } else {
        walk(nested);
      }
    }
  }

  walk(value);
  return parts.join("\n").trim();
}

function stripCodeFence(text: string) {
  if (!text.startsWith("```")) return text;
  return text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}
