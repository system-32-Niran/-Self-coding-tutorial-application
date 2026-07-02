import type {
  AppSettings,
  BridgeTarget,
  CodeReviewResult,
  CommentPreview,
  FileNode,
  GuideDetailMode,
  GuideDetail,
  GuideDetailPack,
  GuideDetailStrategy,
  GuideSession,
  Skill
} from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error ?? "Request failed");
  }

  return payload as T;
}

export const api = {
  getSettings: () => request<AppSettings>("/api/settings"),
  updateSettings: (settings: Partial<AppSettings>) =>
    request<AppSettings>("/api/settings", {
      method: "POST",
      body: JSON.stringify(settings)
    }),
  openProject: (folderPath: string) =>
    request<{ projectId: number; folderPath: string; name: string }>("/api/projects/open", {
      method: "POST",
      body: JSON.stringify({ folderPath })
    }),
  listFiles: () => request<{ files: FileNode[] }>("/api/files"),
  readFile: (relativePath: string) =>
    request<{ relativePath: string; content: string; language: string }>(
      `/api/files/content?path=${encodeURIComponent(relativePath)}`
    ),
  saveFile: (relativePath: string, content: string) =>
    request<{ ok: true }>("/api/files/save", {
      method: "POST",
      body: JSON.stringify({ relativePath, content })
    }),
  createEntry: (payload: { parentPath?: string; name: string; type: "file" | "directory" }) =>
    request<{ ok: true; entry: FileNode }>("/api/files/create", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  renameEntry: (payload: { relativePath: string; newName: string }) =>
    request<{ ok: true; relativePath: string }>("/api/files/rename", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  deleteEntry: (relativePath: string) =>
    request<{ ok: true }>("/api/files/delete", {
      method: "POST",
      body: JSON.stringify({ relativePath })
    }),
  createGuide: (goal: string, currentFile?: string, currentCode?: string, detailStrategy: GuideDetailStrategy = "outline") =>
    request<GuideSession>("/api/guides/create", {
      method: "POST",
      body: JSON.stringify({ goal, currentFile, currentCode, detailStrategy })
    }),
  createBridgeGuidePrompt: (payload: {
    target: BridgeTarget;
    goal: string;
    currentFile?: string;
    currentCode?: string;
  }) =>
    request<{ prompt: string }>("/api/bridge/guide-prompt", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  importBridgeGuide: (responseText: string) =>
    request<GuideSession>("/api/bridge/import-guide", {
      method: "POST",
      body: JSON.stringify({ responseText })
    }),
  listGuideSessions: () => request<{ sessions: GuideSession[] }>("/api/guides/sessions"),
  getGuideSession: (sessionId: number) => request<GuideSession>(`/api/guides/sessions/${sessionId}`),
  renameGuideSession: (sessionId: number, title: string) =>
    request<GuideSession>(`/api/guides/sessions/${sessionId}`, {
      method: "PATCH",
      body: JSON.stringify({ title })
    }),
  deleteGuideSession: (sessionId: number) =>
    request<{ ok: true }>(`/api/guides/sessions/${sessionId}`, {
      method: "DELETE"
    }),
  getGuideDetail: (
    sessionId: number,
    itemId: string,
    goal: string,
    currentCode?: string,
    options?: { depth?: number; mode?: GuideDetailMode }
  ) =>
    request<GuideDetail>("/api/guides/detail", {
      method: "POST",
      body: JSON.stringify({ sessionId, itemId, goal, currentCode, ...options })
    }),
  getGuideDetailPack: (
    sessionId: number,
    itemId: string,
    goal: string,
    currentCode?: string
  ) =>
    request<GuideDetailPack>("/api/guides/detail-pack", {
      method: "POST",
      body: JSON.stringify({ sessionId, itemId, goal, currentCode })
    }),
  analyzeCode: (payload: {
    relativePath?: string;
    code: string;
    goal?: string;
    deep?: boolean;
  }) =>
    request<CodeReviewResult>("/api/analyze/code", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  getSkills: () => request<{ skills: Skill[] }>("/api/skills"),
  upsertSkill: (skill: Partial<Skill> & { name: string; status?: Skill["status"] }) =>
    request<{ skill: Skill }>("/api/skills", {
      method: "POST",
      body: JSON.stringify(skill)
    }),
  createCommentPreview: (payload: {
    relativePath: string;
    goal?: string;
    selectedText?: string;
    guideText?: string;
  }) =>
    request<CommentPreview>("/api/files/comment-preview", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  applyComment: (preview: CommentPreview) =>
    request<{ ok: true; content: string }>("/api/files/apply-comment", {
      method: "POST",
      body: JSON.stringify(preview)
    })
};
