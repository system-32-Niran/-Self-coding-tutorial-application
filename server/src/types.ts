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
  detailGeneration?: GuideDetailGeneration;
  createdAt?: string;
}

export interface ProjectContextFile {
  relativePath: string;
  language: string;
  contentSample: string;
}

export interface ProjectContext {
  rootName: string;
  files: ProjectContextFile[];
  fileTree: string[];
  truncated: boolean;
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
  details: GuideDetail[];
  suggestedSkills: SkillCardInput[];
}

export interface GuideDetailPackBatch {
  packs: Array<{
    itemId: string;
    details: GuideDetail[];
    suggestedSkills?: SkillCardInput[];
  }>;
  suggestedSkills: SkillCardInput[];
  fallbackReason?: string;
}

export interface GuideDetailGeneration {
  strategy: GuideDetailStrategy;
  status: "outline-only" | "complete" | "partial" | "fallback";
  message: string;
}

export interface SkillCardInput {
  name: string;
  category: string;
  definition: string;
  usage: string;
  example: string;
  pitfalls: string;
  practice: string;
}

export interface Skill extends SkillCardInput {
  id: number;
  status: SkillStatus;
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
  suggestedSkills: SkillCardInput[];
}

export interface CommentPreview {
  relativePath: string;
  insertionLine: number;
  comment: string;
  preview: string;
}

export interface FileNode {
  name: string;
  relativePath: string;
  type: "file" | "directory";
  children?: FileNode[];
}

export interface AiProvider {
  createGuide(input: {
    goal: string;
    currentFile?: string;
    currentCode?: string;
    projectContext?: ProjectContext;
    knownSkills: Skill[];
  }): Promise<Omit<GuideSession, "id"> & { suggestedSkills: SkillCardInput[] }>;
  getGuideDetail(input: {
    goal: string;
    item: GuideItem;
    currentCode?: string;
    knownSkills: Skill[];
    depth?: number;
    mode?: GuideDetailMode;
  }): Promise<{ detail: GuideDetail; suggestedSkills: SkillCardInput[] }>;
  getGuideDetailPack(input: {
    goal: string;
    item: GuideItem;
    outlineItems?: GuideItem[];
    currentCode?: string;
    knownSkills: Skill[];
  }): Promise<GuideDetailPack>;
  getGuideDetailPacks(input: {
    goal: string;
    items: GuideItem[];
    currentCode?: string;
    knownSkills: Skill[];
  }): Promise<GuideDetailPackBatch>;
  analyzeCode(input: {
    goal?: string;
    relativePath?: string;
    code: string;
    localResult: CodeReviewResult;
    knownSkills: Skill[];
  }): Promise<CodeReviewResult>;
  createCommentPreview(input: {
    relativePath: string;
    code: string;
    goal?: string;
    guideText?: string;
  }): Promise<CommentPreview>;
}
