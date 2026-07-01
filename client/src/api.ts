import type {
  AppSettings,
  CodeReviewResult,
  CommentPreview,
  FileNode,
  GuideDetail,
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
  createGuide: (goal: string, currentFile?: string, currentCode?: string) =>
    request<GuideSession>("/api/guides/create", {
      method: "POST",
      body: JSON.stringify({ goal, currentFile, currentCode })
    }),
  getGuideDetail: (sessionId: number, itemId: string, goal: string, currentCode?: string) =>
    request<GuideDetail>("/api/guides/detail", {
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
