export function detectStack(goal: string, currentFile = "", code = "") {
  const text = `${goal} ${currentFile} ${code}`.toLowerCase();
  const stack = new Set<string>();
  if (text.includes("java") || currentFile.endsWith(".java")) stack.add("Java");
  if (text.includes("oop") || text.includes("class") || text.includes("constructor")) stack.add("OOP");
  if (text.includes("react") || currentFile.endsWith(".tsx") || currentFile.endsWith(".jsx")) stack.add("React");
  if (text.includes("web") || currentFile.endsWith(".html") || currentFile.endsWith(".css")) stack.add("Web");
  if (text.includes("game")) stack.add("Game");
  if (text.includes("python") || currentFile.endsWith(".py")) stack.add("Python");
  if (text.includes("node") || text.includes("api") || text.includes("backend")) stack.add("Node");
  if (text.includes("database") || text.includes("sqlite") || text.includes("sql")) stack.add("Database");
  if (stack.size === 0) stack.add("General coding");
  return [...stack];
}
