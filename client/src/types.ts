export type ProviderMode = "mock" | "openai" | "claude" | "gemini";
export type SkillStatus = "known" | "learning" | "unknown";
export type GuideDetailMode = "detail" | "more" | "answer";
export type GuideDetailStrategy = "outline" | "all";
export type BridgeTarget = "codex" | "claude" | "antigravity" | "chatgpt" | "gemini";

export interface AppSettings {
  provider: ProviderMode;
  autoCheck: boolean;
  autoCheckDelayMs: number;
  guidanceLevel: "overview" | "adaptive" | "detailed";
  language: "vi" | "en";
  currentProjectPath?: string;
}

export interface FileNode {
  name: string;
  relativePath: string;
  type: "file" | "directory";
  children?: FileNode[];
}

export interface GuideItem {
  id: string;
  title: string;
  summary: string;
  kind: "file" | "feature" | "concept" | "step";
  suggestedFile?: string;
  order: number;
  status?: "todo" | "doing" | "done";
}

export interface GuideSession {
  id: number;
  title?: string;
  goal: string;
  detectedStack: string[];
  items: GuideItem[];
  details?: Record<string, GuideDetail>;
  detailGeneration?: {
    strategy: GuideDetailStrategy;
    status: "outline-only" | "complete" | "partial" | "fallback";
    message: string;
  };
  createdAt?: string;
}

export interface GuideDetail {
  itemId: string;
  mode?: GuideDetailMode;
  depth?: number;
  purpose: string;
  howToUse: string;
  techniques: string[];
  caution: string[];
  commentSkeleton: string[];
  tinyExample: string;
  practiceTasks: string[];
  deeperHints?: string[];
  completeCode?: string;
  answerNotes?: string[];
}

export interface GuideDetailPack {
  details: Record<string, GuideDetail>;
}

export interface Skill {
  id: number;
  name: string;
  category: string;
  status: SkillStatus;
  definition: string;
  usage: string;
  example: string;
  pitfalls: string;
  practice: string;
  notes: string;
}

export interface ReviewWarning {
  severity: "info" | "warning" | "danger";
  title: string;
  message: string;
  line?: number;
  suggestion: string;
}

export interface CodeReviewResult {
  warnings: ReviewWarning[];
  nextSteps: string[];
  suggestedSkills: Omit<Skill, "id" | "status" | "notes">[];
}

export interface CommentPreview {
  relativePath: string;
  insertionLine: number;
  comment: string;
  preview: string;
}
