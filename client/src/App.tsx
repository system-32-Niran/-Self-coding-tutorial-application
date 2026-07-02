import Editor from "@monaco-editor/react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clipboard,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  History,
  Lightbulb,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Search,
  SearchCode,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  User,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MouseEvent } from "react";
import { api } from "./api";
import type {
  AppSettings,
  BridgeTarget,
  CodeReviewResult,
  CommentPreview,
  FileNode,
  GuideDetail,
  GuideDetailMode,
  GuideDetailStrategy,
  GuideItem,
  GuideSession,
  Skill
} from "./types";

const DEFAULT_SETTINGS: AppSettings = {
  provider: "mock",
  autoCheck: false,
  autoCheckDelayMs: 2500,
  guidanceLevel: "adaptive",
  language: "vi"
};

type PanelKey = "project" | "guide" | "editor" | "learning" | "detail";
type DetailView = "guide" | "skill" | "answer-overview";
type SkillFilter = Skill["status"] | "all";

const PANEL_LABELS: Record<PanelKey, string> = {
  project: "Project",
  guide: "Guide",
  editor: "Editor",
  learning: "Learning",
  detail: "Chi tiết"
};

function languageFromPath(path?: string) {
  if (!path) return "plaintext";
  if (path.endsWith(".java")) return "java";
  if (path.endsWith(".tsx") || path.endsWith(".ts")) return "typescript";
  if (path.endsWith(".jsx") || path.endsWith(".js")) return "javascript";
  if (path.endsWith(".py")) return "python";
  if (path.endsWith(".html")) return "html";
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".json")) return "json";
  if (path.endsWith(".md")) return "markdown";
  return "plaintext";
}

function detailKey(itemId: string, mode: GuideDetailMode, depth: number) {
  return `${itemId}:${mode}:${depth}`;
}

const DETAIL_PACK_VARIANTS: Array<{ mode: GuideDetailMode; depth: number; label: string }> = [
  { mode: "detail", depth: 1, label: "Gợi ý chi tiết" },
  { mode: "more", depth: 2, label: "Chi tiết hơn" },
  { mode: "answer", depth: 1, label: "Đáp án" }
];

function detailPackKeys(itemId: string) {
  return DETAIL_PACK_VARIANTS.map((variant) => detailKey(itemId, variant.mode, variant.depth));
}

function firstDetailKeyForItem(cache: Record<string, GuideDetail>, itemId: string) {
  return detailPackKeys(itemId).find((key) => cache[key]) ?? "";
}

function buildGuideDetailText(item: GuideItem, detail: GuideDetail) {
  return [
    `# ${item.order}. ${item.title}`,
    `## Mục đích\n${detail.purpose}`,
    `## Cách dùng\n${detail.howToUse}`,
    detail.techniques.length ? `## Kỹ thuật liên quan\n${detail.techniques.map((technique) => `- ${technique}`).join("\n")}` : "",
    detail.commentSkeleton.length ? `## Comment hướng dẫn\n${detail.commentSkeleton.join("\n")}` : "",
    detail.caution.length ? `## Lưu ý\n${detail.caution.map((item) => `- ${item}`).join("\n")}` : "",
    detail.tinyExample ? `## Ví dụ nhỏ\n${detail.tinyExample}` : "",
    detail.completeCode ? `## Code hoàn chỉnh\n${detail.completeCode}` : "",
    detail.practiceTasks.length ? `## Bài luyện\n${detail.practiceTasks.map((task) => `- ${task}`).join("\n")}` : "",
    detail.answerNotes?.length ? `## Ghi chú đáp án\n${detail.answerNotes.map((note) => `- ${note}`).join("\n")}` : ""
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildAnswerOverviewText(entries: Array<{ item: GuideItem; detail: GuideDetail }>) {
  return [
    "# Tổng đáp án",
    ...entries.map(({ item, detail }) =>
      [
        `## ${item.order}. ${item.title}`,
        detail.purpose ? `### Mục đích\n${detail.purpose}` : "",
        detail.commentSkeleton.length ? `### Comment hướng dẫn\n${detail.commentSkeleton.join("\n")}` : "",
        detail.completeCode ? `### Code hoàn chỉnh\n${detail.completeCode}` : detail.tinyExample ? `### Ví dụ\n${detail.tinyExample}` : "",
        detail.answerNotes?.length ? `### Ghi chú\n${detail.answerNotes.map((note) => `- ${note}`).join("\n")}` : ""
      ]
        .filter(Boolean)
        .join("\n\n")
    )
  ].join("\n\n");
}

function formatDate(value?: string) {
  if (!value) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit"
  }).format(new Date(value));
}

function statusLabel(status: Skill["status"]) {
  if (status === "known") return "Đã biết";
  if (status === "learning") return "Đang học";
  return "Chưa biết";
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [projectPath, setProjectPath] = useState("");
  const [files, setFiles] = useState<FileNode[]>([]);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [selectedFile, setSelectedFile] = useState("");
  const [code, setCode] = useState("");
  const [savedCode, setSavedCode] = useState("");
  const [goal, setGoal] = useState("");
  const [bridgeTarget, setBridgeTarget] = useState<BridgeTarget>("codex");
  const [bridgePrompt, setBridgePrompt] = useState("");
  const [bridgeResponse, setBridgeResponse] = useState("");
  const [guideDetailStrategy, setGuideDetailStrategy] = useState<GuideDetailStrategy>("outline");
  const [guide, setGuide] = useState<GuideSession | null>(null);
  const [guideSessions, setGuideSessions] = useState<GuideSession[]>([]);
  const [expandedSessionId, setExpandedSessionId] = useState<number | null>(null);
  const [selectedGuideItem, setSelectedGuideItem] = useState<GuideItem | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, GuideDetail>>({});
  const [activeDetailKey, setActiveDetailKey] = useState("");
  const [detailView, setDetailView] = useState<DetailView>("guide");
  const [review, setReview] = useState<CodeReviewResult | null>(null);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null);
  const [skillFilter, setSkillFilter] = useState<SkillFilter>("unknown");
  const [skillQuery, setSkillQuery] = useState("");
  const [preview, setPreview] = useState<CommentPreview | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [detailExpanded, setDetailExpanded] = useState(false);
  const [visiblePanels, setVisiblePanels] = useState<Record<PanelKey, boolean>>({
    project: true,
    guide: true,
    editor: true,
    learning: true,
    detail: true
  });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  const autoTimer = useRef<number | null>(null);
  const folderDialogRef = useRef<HTMLInputElement | null>(null);
  const detailPanelRef = useRef<HTMLElement | null>(null);
  const detailPackRequests = useRef<Set<string>>(new Set());

  const hasUnsavedChanges = selectedFile.length > 0 && code !== savedCode;
  const selectedDetail = activeDetailKey ? detailCache[activeDetailKey] : undefined;
  const activeGoal = guide?.goal ?? goal;
  const answerOverviewEntries = useMemo(
    () =>
      guide
        ? guide.items
            .map((item) => ({ item, detail: detailCache[detailKey(item.id, "answer", 1)] }))
            .filter((entry): entry is { item: GuideItem; detail: GuideDetail } => Boolean(entry.detail))
        : [],
    [detailCache, guide]
  );

  const skillCounts = useMemo(
    () => ({
      known: skills.filter((skill) => skill.status === "known").length,
      learning: skills.filter((skill) => skill.status === "learning").length,
      unknown: skills.filter((skill) => skill.status === "unknown").length
    }),
    [skills]
  );

  const filteredSkills = useMemo(() => {
    const query = skillQuery.trim().toLowerCase();
    return skills.filter((skill) => {
      const matchesStatus = skillFilter === "all" || skill.status === skillFilter;
      const searchable = [skill.name, skill.category, skill.definition, skill.usage].join(" ").toLowerCase();
      return matchesStatus && (!query || searchable.includes(query));
    });
  }, [skillFilter, skillQuery, skills]);

  const workspaceStyle = useMemo<CSSProperties>(() => {
    const columns = [
      visiblePanels.project ? "280px" : "",
      visiblePanels.guide ? "minmax(300px, 0.9fr)" : "",
      visiblePanels.editor ? "minmax(420px, 1.45fr)" : "",
      visiblePanels.learning ? "330px" : ""
    ].filter(Boolean);

    return {
      gridTemplateColumns: columns.length ? columns.join(" ") : "minmax(0, 1fr)",
      gridTemplateRows: visiblePanels.detail ? "minmax(0, 1fr) minmax(260px, 330px)" : "minmax(0, 1fr)"
    };
  }, [visiblePanels]);

  useEffect(() => {
    const input = folderDialogRef.current;
    input?.setAttribute("webkitdirectory", "");
    input?.setAttribute("directory", "");
    void bootstrap();
  }, []);

  useEffect(() => {
    if (!settings.autoCheck || !code || !selectedFile) return;
    if (autoTimer.current) window.clearTimeout(autoTimer.current);
    autoTimer.current = window.setTimeout(() => {
      void analyze(false);
    }, settings.autoCheckDelayMs);
    return () => {
      if (autoTimer.current) window.clearTimeout(autoTimer.current);
    };
  }, [code, selectedFile, settings.autoCheck, settings.autoCheckDelayMs]);

  useEffect(() => {
    if (detailView === "skill" && selectedSkill && visiblePanels.detail) {
      detailPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [detailView, selectedSkill, visiblePanels.detail]);

  useEffect(() => {
    if (detailView === "guide" && selectedGuideItem && visiblePanels.detail) {
      detailPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [activeDetailKey, detailView, selectedGuideItem, visiblePanels.detail]);

  async function bootstrap() {
    try {
      const [loadedSettings, loadedSkills, sessions] = await Promise.all([
        api.getSettings(),
        api.getSkills(),
        api.listGuideSessions()
      ]);
      setSettings({ ...DEFAULT_SETTINGS, ...loadedSettings });
      setProjectPath(loadedSettings.currentProjectPath ?? "");
      setSkills(loadedSkills.skills);
      setGuideSessions(sessions.sessions);
      if (loadedSettings.currentProjectPath) {
        await refreshFiles();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tải cấu hình");
    }
  }

  async function refreshFiles() {
    const tree = await api.listFiles();
    setFiles(tree.files);
  }

  async function openProject() {
    if (!projectPath.trim()) return;
    setBusy("open-project");
    try {
      const project = await api.openProject(projectPath.trim());
      const tree = await api.listFiles();
      setSettings((current) => ({ ...current, currentProjectPath: project.folderPath }));
      setProjectPath(project.folderPath);
      setFiles(tree.files);
      setExpandedFolders(new Set());
      setMessage(`Đã mở ${project.name}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể mở folder");
    } finally {
      setBusy("");
    }
  }

  async function chooseFolderWithDialog() {
    const picker = (window as Window & { showDirectoryPicker?: () => Promise<{ name: string }> }).showDirectoryPicker;
    if (picker) {
      try {
        const handle = await picker();
        setMessage(`Đã chọn "${handle.name}". Trình duyệt không cung cấp đường dẫn tuyệt đối, nên bạn hãy nhập/paste path rồi bấm Enter để backend mở folder.`);
      } catch {
        setMessage("Bạn đã hủy chọn folder");
      }
      return;
    }

    folderDialogRef.current?.click();
  }

  function handleBrowserFolderSelection(filesList: FileList | null) {
    if (!filesList?.length) return;
    const firstFile = filesList[0] as File & { webkitRelativePath?: string };
    const folderName = firstFile.webkitRelativePath?.split("/")[0] ?? firstFile.name;
    setMessage(`Đã chọn "${folderName}" trong browser. Vì browser không trả đường dẫn thật, bạn vẫn cần nhập/paste path để app đọc và sửa file local.`);
    if (folderDialogRef.current) folderDialogRef.current.value = "";
  }

  async function openFile(relativePath: string) {
    setBusy(`file:${relativePath}`);
    try {
      const file = await api.readFile(relativePath);
      setSelectedFile(file.relativePath);
      setCode(file.content);
      setSavedCode(file.content);
      setReview(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể mở file");
    } finally {
      setBusy("");
    }
  }

  async function saveFile() {
    if (!selectedFile) return;
    setBusy("save");
    try {
      await api.saveFile(selectedFile, code);
      setSavedCode(code);
      setMessage("Đã lưu file");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể lưu file");
    } finally {
      setBusy("");
    }
  }

  async function createEntry(parentPath: string | undefined, type: "file" | "directory") {
    const label = type === "file" ? "file" : "thư mục";
    const name = window.prompt(`Tên ${label} mới`);
    if (!name?.trim()) return;
    setBusy("file-action");
    try {
      await api.createEntry({ parentPath, name: name.trim(), type });
      if (parentPath) {
        setExpandedFolders((current) => new Set(current).add(parentPath));
      }
      await refreshFiles();
      setMessage(`Đã tạo ${label}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Không thể tạo ${label}`);
    } finally {
      setBusy("");
    }
  }

  async function renameEntry(node: FileNode) {
    const nextName = window.prompt("Tên mới", node.name);
    if (!nextName?.trim() || nextName.trim() === node.name) return;
    setBusy("file-action");
    try {
      const result = await api.renameEntry({ relativePath: node.relativePath, newName: nextName.trim() });
      if (selectedFile === node.relativePath) {
        setSelectedFile(result.relativePath);
      }
      await refreshFiles();
      setMessage("Đã đổi tên");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể đổi tên");
    } finally {
      setBusy("");
    }
  }

  async function deleteEntry(node: FileNode) {
    const confirmed = window.confirm(`Xóa "${node.relativePath}"? Hành động này sẽ xóa khỏi folder local.`);
    if (!confirmed) return;
    setBusy("file-action");
    try {
      await api.deleteEntry(node.relativePath);
      if (selectedFile === node.relativePath || selectedFile.startsWith(`${node.relativePath}/`)) {
        setSelectedFile("");
        setCode("");
        setSavedCode("");
      }
      await refreshFiles();
      setMessage("Đã xóa");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể xóa");
    } finally {
      setBusy("");
    }
  }

  function toggleFolder(relativePath: string) {
    setExpandedFolders((current) => {
      const next = new Set(current);
      if (next.has(relativePath)) next.delete(relativePath);
      else next.add(relativePath);
      return next;
    });
  }

  async function updateSettings(patch: Partial<AppSettings>) {
    try {
      const updated = await api.updateSettings(patch);
      setSettings({ ...DEFAULT_SETTINGS, ...updated });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể lưu setting");
    }
  }

  async function refreshGuideSessions() {
    const sessions = await api.listGuideSessions();
    setGuideSessions(sessions.sessions);
  }

  async function createGuide() {
    if (!goal.trim()) return;
    setBusy("guide");
    try {
      const nextGuide = await api.createGuide(goal.trim(), selectedFile, code, guideDetailStrategy);
      const details = nextGuide.details ?? {};
      const firstItem = nextGuide.items[0] ?? null;
      setGuide(nextGuide);
      setExpandedSessionId(nextGuide.id);
      setSelectedGuideItem(firstItem);
      setDetailCache(details);
      setActiveDetailKey(firstItem ? firstDetailKeyForItem(details, firstItem.id) : "");
      setDetailView("guide");
      setMessage(nextGuide.detailGeneration?.message ?? "Đã tạo hướng dẫn tổng quát");
      await Promise.all([refreshSkills(), refreshGuideSessions()]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tạo guide");
    } finally {
      setBusy("");
    }
  }

  async function copyBridgePrompt() {
    if (!goal.trim()) return;
    setBusy("bridge-prompt");
    try {
      const response = await api.createBridgeGuidePrompt({
        target: bridgeTarget,
        goal: goal.trim(),
        currentFile: selectedFile,
        currentCode: code
      });
      setBridgePrompt(response.prompt);
      try {
        await navigator.clipboard.writeText(response.prompt);
        setMessage("Đã copy prompt cho AI ngoài");
      } catch {
        setMessage("Đã tạo prompt, hãy mở phần Prompt đã tạo để copy thủ công");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tạo prompt bridge");
    } finally {
      setBusy("");
    }
  }

  async function importBridgeGuide() {
    if (!bridgeResponse.trim()) return;
    setBusy("bridge-import");
    try {
      const nextGuide = await api.importBridgeGuide(bridgeResponse.trim());
      const details = nextGuide.details ?? {};
      const firstItem = nextGuide.items[0] ?? null;
      setGuide(nextGuide);
      setExpandedSessionId(nextGuide.id);
      setGoal(nextGuide.goal);
      setSelectedGuideItem(firstItem);
      setDetailCache(details);
      setActiveDetailKey(firstItem ? firstDetailKeyForItem(details, firstItem.id) : "");
      setDetailView("guide");
      setBridgeResponse("");
      setMessage("Đã import hướng dẫn từ AI ngoài");
      await Promise.all([refreshSkills(), refreshGuideSessions()]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể import kết quả bridge");
    } finally {
      setBusy("");
    }
  }

  async function loadGuideSession(sessionId: number) {
    if (expandedSessionId === sessionId && guide?.id === sessionId) {
      setExpandedSessionId(null);
      return;
    }
    setBusy(`session:${sessionId}`);
    try {
      const session = await api.getGuideSession(sessionId);
      const details = session.details ?? {};
      const firstItem = session.items[0] ?? null;
      setGuide(session);
      setExpandedSessionId(session.id);
      setGoal(session.goal);
      setSelectedGuideItem(firstItem);
      setDetailCache(details);
      setActiveDetailKey(firstItem ? firstDetailKeyForItem(details, firstItem.id) : "");
      setDetailView("guide");
      setMessage("Đã mở lại phiên hướng dẫn");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể mở phiên hướng dẫn");
    } finally {
      setBusy("");
    }
  }

  async function renameGuideSession(session: GuideSession, event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const title = window.prompt("Tên phiên mới", session.title ?? session.goal);
    if (!title?.trim()) return;
    setBusy(`rename-session:${session.id}`);
    try {
      const updated = await api.renameGuideSession(session.id, title.trim());
      setGuideSessions((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      if (guide?.id === updated.id) setGuide(updated);
      setMessage("Đã đổi tên phiên");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể đổi tên phiên");
    } finally {
      setBusy("");
    }
  }

  async function deleteGuideSession(session: GuideSession, event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const confirmed = window.confirm(`Xóa phiên "${session.title ?? session.goal}"?`);
    if (!confirmed) return;
    setBusy(`delete-session:${session.id}`);
    try {
      await api.deleteGuideSession(session.id);
      setGuideSessions((current) => current.filter((item) => item.id !== session.id));
      if (guide?.id === session.id) {
        setGuide(null);
        setExpandedSessionId(null);
        setSelectedGuideItem(null);
        setDetailCache({});
        setActiveDetailKey("");
      }
      setMessage("Đã xóa phiên");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể xóa phiên");
    } finally {
      setBusy("");
    }
  }

  function selectGuideItem(item: GuideItem) {
    setSelectedGuideItem(item);
    setDetailView("guide");
    setVisiblePanels((current) => ({ ...current, detail: true }));
    setActiveDetailKey(firstDetailKeyForItem(detailCache, item.id));
  }

  function selectCachedDetail(key: string) {
    if (detailCache[key]) {
      setActiveDetailKey(key);
      setDetailView("guide");
      setVisiblePanels((current) => ({ ...current, detail: true }));
    }
  }

  async function loadDetailPack(item: GuideItem) {
    if (!guide) return;
    const requestKey = `${guide.id}:${item.id}`;
    const packKeys = detailPackKeys(item.id);
    const cachedPack = Object.fromEntries(packKeys.filter((key) => detailCache[key]).map((key) => [key, detailCache[key]]));
    setSelectedGuideItem(item);
    setDetailView("guide");
    setVisiblePanels((current) => ({ ...current, detail: true }));

    if (Object.keys(cachedPack).length === packKeys.length) {
      setActiveDetailKey(detailKey(item.id, "detail", 1));
      return;
    }

    if (detailPackRequests.current.has(requestKey)) return;
    detailPackRequests.current.add(requestKey);
    setBusy(`detail-pack:${item.id}`);
    try {
      const response = await api.getGuideDetailPack(guide.id, item.id, guide.goal, code);
      const nextActiveKey = response.details[detailKey(item.id, "detail", 1)]
        ? detailKey(item.id, "detail", 1)
        : Object.keys(response.details)[0] ?? firstDetailKeyForItem(detailCache, item.id);
      setDetailCache((current) => ({ ...current, ...response.details }));
      setGuide((current) =>
        current?.id === guide.id
          ? {
              ...current,
              details: {
                ...(current.details ?? {}),
                ...response.details
              }
            }
          : current
      );
      setActiveDetailKey(nextActiveKey);
      await refreshSkills();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tải chi tiết");
    } finally {
      detailPackRequests.current.delete(requestKey);
      setBusy("");
    }
  }

  async function analyze(deep: boolean) {
    if (!code.trim()) return;
    setBusy(deep ? "analyze-deep" : "analyze");
    try {
      const result = await api.analyzeCode({
        relativePath: selectedFile,
        code,
        goal: activeGoal,
        deep
      });
      setReview(result);
      setMessage(deep ? "Đã kiểm tra sâu" : "Đã kiểm tra nhanh");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể phân tích code");
    } finally {
      setBusy("");
    }
  }

  async function refreshSkills() {
    const loaded = await api.getSkills();
    setSkills(loaded.skills);
  }

  async function copyText(text: string, successMessage = "Đã copy") {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setMessage(successMessage);
    } catch {
      setMessage("Không thể copy tự động, trình duyệt có thể đang chặn clipboard");
    }
  }

  async function confirmSkill(skill: Skill, status: Skill["status"]) {
    try {
      const response = await api.upsertSkill({ ...skill, status });
      setSkills((current) => current.map((item) => (item.id === response.skill.id ? response.skill : item)));
      setSelectedSkill((current) => (current?.id === response.skill.id ? response.skill : current));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể cập nhật kỹ năng");
    }
  }

  async function addSuggestedSkill(suggestion: CodeReviewResult["suggestedSkills"][number], status: Skill["status"]) {
    try {
      const response = await api.upsertSkill({ ...suggestion, status });
      setSkills((current) => {
        const exists = current.some((item) => item.id === response.skill.id);
        return exists ? current.map((item) => (item.id === response.skill.id ? response.skill : item)) : [response.skill, ...current];
      });
      setSelectedSkill(response.skill);
      setDetailView("skill");
      setVisiblePanels((current) => ({ ...current, detail: true }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể thêm kỹ năng");
    }
  }

  function openSkill(skill: Skill) {
    setSelectedSkill(skill);
    setDetailView("skill");
    setVisiblePanels((current) => ({ ...current, detail: true }));
  }

  function openAnswerOverview() {
    setDetailView("answer-overview");
    setVisiblePanels((current) => ({ ...current, detail: true }));
  }

  async function createCommentPreview() {
    if (!selectedFile || !selectedGuideItem) return;
    setBusy("comment-preview");
    try {
      const nextPreview = await api.createCommentPreview({
        relativePath: selectedFile,
        goal: activeGoal,
        guideText: selectedDetail
          ? [selectedDetail.purpose, selectedDetail.howToUse, ...selectedDetail.commentSkeleton].join("\n")
          : selectedGuideItem.summary
      });
      setPreview(nextPreview);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tạo comment preview");
    } finally {
      setBusy("");
    }
  }

  async function applyComment() {
    if (!preview) return;
    setBusy("apply-comment");
    try {
      const result = await api.applyComment(preview);
      setCode(result.content);
      setSavedCode(result.content);
      setPreview(null);
      setMessage("Đã chèn comment hướng dẫn");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể chèn comment");
    } finally {
      setBusy("");
    }
  }

  function togglePanel(panel: PanelKey) {
    setVisiblePanels((current) => ({ ...current, [panel]: !current[panel] }));
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <BookOpen size={22} />
          <div>
            <strong>Self Code Guide</strong>
            <span>Workspace học code cá nhân</span>
          </div>
        </div>
        <div className="topbar-controls">
          <div className="panel-toggle-row" aria-label="Bật tắt khu vực làm việc">
            {(Object.keys(PANEL_LABELS) as PanelKey[]).map((panel) => (
              <button
                key={panel}
                className={visiblePanels[panel] ? "mini-toggle active" : "mini-toggle"}
                onClick={() => togglePanel(panel)}
                type="button"
              >
                {PANEL_LABELS[panel]}
              </button>
            ))}
          </div>
          <label className="select-label">
            Provider
            <select
              value={settings.provider}
              onChange={(event) => void updateSettings({ provider: event.target.value as AppSettings["provider"] })}
            >
              <option value="mock">Mock</option>
              <option value="openai">OpenAI</option>
              <option value="claude">Claude</option>
              <option value="gemini">Gemini</option>
            </select>
          </label>
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={settings.autoCheck}
              onChange={(event) => void updateSettings({ autoCheck: event.target.checked })}
            />
            Auto check
          </label>
          <button className="icon-button" onClick={() => setProfileOpen(true)} title="Profile" type="button">
            <User size={17} />
          </button>
          <Settings size={18} />
        </div>
      </header>

      <main className="workspace-grid" style={workspaceStyle}>
        {visiblePanels.project && (
          <aside className="panel explorer-panel">
            <div className="panel-title">
              <FolderOpen size={18} />
              <span>Project</span>
              <button className="ghost-icon" onClick={() => void refreshFiles()} title="Refresh" type="button">
                <RefreshCw size={15} />
              </button>
            </div>
            <div className="folder-row">
              <input
                value={projectPath}
                onChange={(event) => setProjectPath(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void openProject();
                }}
                placeholder="D:\\Ninh\\Projects\\TenProject"
              />
              <button className="icon-button primary" onClick={() => void chooseFolderWithDialog()} title="Chọn folder" type="button">
                <FolderOpen size={17} />
              </button>
              <input
                ref={folderDialogRef}
                type="file"
                multiple
                className="hidden-input"
                onChange={(event) => handleBrowserFolderSelection(event.currentTarget.files)}
              />
            </div>
            <div className="explorer-actions">
              <button onClick={() => void createEntry(undefined, "file")} disabled={busy === "file-action"} type="button">
                <FilePlus2 size={15} />
                File
              </button>
              <button onClick={() => void createEntry(undefined, "directory")} disabled={busy === "file-action"} type="button">
                <FolderPlus size={15} />
                Folder
              </button>
              <button onClick={() => void openProject()} disabled={busy === "open-project"} type="button">
                {busy === "open-project" ? <Loader2 className="spin" size={15} /> : <Play size={15} />}
                Enter path
              </button>
            </div>
            <div className="file-list tree-scroll">
              {files.length === 0 ? (
                <p className="muted">Chưa có file được nạp.</p>
              ) : (
                <FileTree
                  nodes={files}
                  expandedFolders={expandedFolders}
                  selectedFile={selectedFile}
                  busy={busy}
                  onToggleFolder={toggleFolder}
                  onOpenFile={(relativePath) => void openFile(relativePath)}
                  onCreateEntry={(parentPath, type) => void createEntry(parentPath, type)}
                  onRenameEntry={(node) => void renameEntry(node)}
                  onDeleteEntry={(node) => void deleteEntry(node)}
                />
              )}
            </div>
          </aside>
        )}

        {visiblePanels.guide && (
          <section className="panel guide-panel">
            <div className="panel-title">
              <Sparkles size={18} />
              <span>Guide</span>
            </div>
            <textarea
              className="goal-input"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="Ví dụ: Tôi muốn làm app quản lý sinh viên bằng Java OOP..."
            />
            <div className="guide-create-row">
              <select value={guideDetailStrategy} onChange={(event) => setGuideDetailStrategy(event.target.value as GuideDetailStrategy)}>
                <option value="outline">Từng phần</option>
                <option value="all">Tạo tất cả</option>
              </select>
              <button className="wide-button primary" onClick={() => void createGuide()} disabled={busy === "guide"} type="button">
                {busy === "guide" ? <Loader2 className="spin" size={17} /> : <Play size={17} />}
                Tạo hướng dẫn
              </button>
            </div>

            <details className="bridge-box">
              <summary className="bridge-summary">Manual Bridge</summary>
              <div className="bridge-body">
                <div className="bridge-controls">
                  <select value={bridgeTarget} onChange={(event) => setBridgeTarget(event.target.value as BridgeTarget)}>
                    <option value="codex">Codex</option>
                    <option value="claude">Claude</option>
                    <option value="antigravity">Antigravity</option>
                    <option value="chatgpt">ChatGPT</option>
                    <option value="gemini">Gemini Web</option>
                  </select>
                  <button className="wide-button" onClick={() => void copyBridgePrompt()} disabled={!goal.trim() || busy === "bridge-prompt"} type="button">
                    {busy === "bridge-prompt" ? <Loader2 className="spin" size={16} /> : <Clipboard size={16} />}
                    Copy Prompt
                  </button>
                </div>
                <textarea
                  className="bridge-response"
                  value={bridgeResponse}
                  onChange={(event) => setBridgeResponse(event.target.value)}
                  placeholder="Dán JSON từ AI ngoài vào đây"
                />
                <button className="wide-button" onClick={() => void importBridgeGuide()} disabled={!bridgeResponse.trim() || busy === "bridge-import"} type="button">
                  {busy === "bridge-import" ? <Loader2 className="spin" size={16} /> : <Upload size={16} />}
                  Import
                </button>
                {bridgePrompt ? (
                  <details className="bridge-prompt-preview">
                    <summary>Prompt đã tạo</summary>
                    <textarea readOnly value={bridgePrompt} />
                  </details>
                ) : null}
              </div>
            </details>

            <div className="panel-title compact">
              <History size={17} />
              <span>Phiên gần đây</span>
            </div>
            <div className="guide-history">
              {guideSessions.length === 0 ? (
                <p className="muted">Chưa có phiên hướng dẫn.</p>
              ) : (
                guideSessions.slice(0, 12).map((session) => {
                  const expanded = expandedSessionId === session.id;
                  const sessionItems = guide?.id === session.id ? guide.items : session.items;
                  return (
                    <div className={expanded ? "session-card active" : "session-card"} key={session.id}>
                      <div className="session-header">
                        <button className="session-main" onClick={() => void loadGuideSession(session.id)} type="button">
                          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          <span>
                            <strong>{session.title ?? session.goal}</strong>
                            <small>{formatDate(session.createdAt)} · {session.detectedStack.join(", ") || "General"}</small>
                          </span>
                        </button>
                        <div className="session-actions">
                          <button
                            onClick={(event) => void renameGuideSession(session, event)}
                            disabled={busy === `rename-session:${session.id}`}
                            title="Đổi tên phiên"
                            type="button"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={(event) => void deleteGuideSession(session, event)}
                            disabled={busy === `delete-session:${session.id}`}
                            title="Xóa phiên"
                            type="button"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      {expanded && (
                        <div className="session-dropdown">
                          {sessionItems.map((item) => (
                            <button
                              key={item.id}
                              className={selectedGuideItem?.id === item.id && detailView === "guide" ? "guide-item active" : "guide-item"}
                              onClick={() => selectGuideItem(item)}
                              type="button"
                            >
                              <span className="guide-order">{item.order}</span>
                              <span>
                                <strong>{item.title}</strong>
                                <small>{item.summary}</small>
                              </span>
                              <ChevronRight size={16} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {visiblePanels.editor && (
          <section className="panel editor-panel">
            <div className="editor-toolbar">
              <div>
                <strong>{selectedFile || "Chưa chọn file"}</strong>
                <span>{languageFromPath(selectedFile)}</span>
              </div>
              <div className="toolbar-actions">
                <button className="icon-button" onClick={() => void saveFile()} disabled={!hasUnsavedChanges || busy === "save"} title="Save" type="button">
                  {busy === "save" ? <Loader2 className="spin" size={17} /> : <Save size={17} />}
                </button>
                <button className="icon-button" onClick={() => void analyze(false)} disabled={!code.trim()} title="Analyze" type="button">
                  <SearchCode size={17} />
                </button>
                <button className="icon-button primary" onClick={() => void analyze(true)} disabled={!code.trim()} title="Deep check" type="button">
                  {busy === "analyze-deep" ? <Loader2 className="spin" size={17} /> : <Lightbulb size={17} />}
                </button>
              </div>
            </div>
            <div className="editor-frame">
              <Editor
                height="100%"
                language={languageFromPath(selectedFile)}
                value={code}
                onChange={(value) => setCode(value ?? "")}
                theme="vs-light"
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  wordWrap: "on",
                  tabSize: 2,
                  smoothScrolling: true
                }}
              />
            </div>
          </section>
        )}

        {visiblePanels.learning && (
          <aside className="panel learning-panel">
            <div className="panel-title">
              <AlertTriangle size={18} />
              <span>Review</span>
            </div>
            <div className="review-list">
              {review?.warnings.length ? (
                review.warnings.map((warning, index) => (
                  <div className={`review-item ${warning.severity}`} key={`${warning.title}-${index}`}>
                    <strong>{warning.title}</strong>
                    <p>{warning.message}</p>
                    <small>{warning.suggestion}</small>
                  </div>
                ))
              ) : (
                <p className="muted">Chưa có cảnh báo.</p>
              )}
            </div>

            <div className="panel-title compact">
              <BookOpen size={18} />
              <span>Kỹ thuật</span>
            </div>
            <div className="skill-toolbar">
              <label className="search-box">
                <Search size={15} />
                <input value={skillQuery} onChange={(event) => setSkillQuery(event.target.value)} placeholder="Tìm kỹ thuật" />
              </label>
              <select value={skillFilter} onChange={(event) => setSkillFilter(event.target.value as SkillFilter)}>
                <option value="unknown">Chưa biết</option>
                <option value="learning">Đang học</option>
                <option value="known">Đã biết</option>
                <option value="all">Tất cả</option>
              </select>
            </div>
            <div className="skill-list">
              {review?.suggestedSkills.map((skill) => (
                <div className="skill-item suggested" key={skill.name}>
                  <strong>{skill.name}</strong>
                  <p>{skill.definition}</p>
                  <div className="status-row">
                    <button onClick={() => void addSuggestedSkill(skill, "known")} type="button">Đã biết</button>
                    <button onClick={() => void addSuggestedSkill(skill, "learning")} type="button">Đang học</button>
                    <button onClick={() => void addSuggestedSkill(skill, "unknown")} type="button">Chưa biết</button>
                  </div>
                </div>
              ))}
              {filteredSkills.length === 0 ? (
                <p className="muted">Không có kỹ thuật phù hợp bộ lọc.</p>
              ) : (
                filteredSkills.map((skill) => (
                  <button
                    className={selectedSkill?.id === skill.id && detailView === "skill" ? "skill-item skill-button active" : "skill-item skill-button"}
                    key={skill.id}
                    onClick={() => openSkill(skill)}
                    type="button"
                  >
                    <span>
                      <strong>{skill.name}</strong>
                      <small>{skill.category} · {statusLabel(skill.status)}</small>
                    </span>
                    <p>{skill.definition}</p>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}

        {visiblePanels.detail && (
          <section className={detailExpanded ? "panel detail-panel expanded" : "panel detail-panel"} ref={detailPanelRef}>
            <button
              className="icon-button detail-expand-button"
              onClick={() => setDetailExpanded((current) => !current)}
              title={detailExpanded ? "Thu nhỏ chi tiết" : "Phóng to chi tiết"}
              type="button"
            >
              {detailExpanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
            {detailView === "skill" && selectedSkill ? (
              <SkillDetail skill={selectedSkill} onConfirm={(status) => void confirmSkill(selectedSkill, status)} />
            ) : detailView === "answer-overview" ? (
              <AnswerOverviewPanel
                entries={answerOverviewEntries}
                missingItems={guide?.items.filter((item) => !detailCache[detailKey(item.id, "answer", 1)]) ?? []}
                onCopy={(text, label) => void copyText(text, label)}
              />
            ) : (
              <GuideDetailPanel
                busy={busy}
                selectedGuideItem={selectedGuideItem}
                selectedDetail={selectedDetail}
                detailCache={detailCache}
                activeDetailKey={activeDetailKey}
                selectedFile={selectedFile}
                onLoadPack={(item) => void loadDetailPack(item)}
                onSelectDetail={selectCachedDetail}
                onOpenAnswerOverview={openAnswerOverview}
                onCreateComment={() => void createCommentPreview()}
                answerOverviewCount={answerOverviewEntries.length}
                onCopy={(text, label) => void copyText(text, label)}
              />
            )}
          </section>
        )}
      </main>

      {profileOpen && (
        <aside className="profile-drawer">
          <div className="profile-header">
            <div>
              <strong>Profile</strong>
              <span>Hồ sơ học tập cá nhân</span>
            </div>
            <button className="icon-button" onClick={() => setProfileOpen(false)} type="button">
              <X size={17} />
            </button>
          </div>
          <div className="profile-stats">
            <span><strong>{skillCounts.unknown}</strong> Chưa biết</span>
            <span><strong>{skillCounts.learning}</strong> Đang học</span>
            <span><strong>{skillCounts.known}</strong> Đã biết</span>
          </div>
          <div className="panel-title compact">
            <BookOpen size={17} />
            <span>Ôn lại kỹ thuật đã học</span>
          </div>
          <div className="profile-review-list">
            {skills.filter((skill) => skill.status === "known" || skill.status === "learning").length === 0 ? (
              <p className="muted">Chưa có kỹ thuật để ôn lại.</p>
            ) : (
              skills
                .filter((skill) => skill.status === "known" || skill.status === "learning")
                .map((skill) => (
                  <button
                    key={skill.id}
                    className="history-item"
                    onClick={() => {
                      openSkill(skill);
                      setProfileOpen(false);
                      setVisiblePanels((current) => ({ ...current, detail: true, learning: true }));
                    }}
                    type="button"
                  >
                    <strong>{skill.name}</strong>
                    <small>{skill.practice || skill.usage}</small>
                  </button>
                ))
            )}
          </div>
        </aside>
      )}

      {preview && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>Preview comment</h2>
            <p>{preview.relativePath} - dòng {preview.insertionLine}</p>
            <pre>{preview.preview}</pre>
            <div className="modal-actions">
              <button onClick={() => setPreview(null)} type="button">Hủy</button>
              <button onClick={() => void copyText(preview.comment, "Đã copy comment preview")} type="button">
                <Clipboard size={17} />
                Copy comment
              </button>
              <button className="primary" onClick={() => void applyComment()} type="button">
                <Check size={17} />
                Chèn comment
              </button>
            </div>
          </div>
        </div>
      )}

      {message && (
        <button className="toast" onClick={() => setMessage("")} type="button">
          {message}
        </button>
      )}
    </div>
  );
}

interface FileTreeProps {
  nodes: FileNode[];
  expandedFolders: Set<string>;
  selectedFile: string;
  busy: string;
  onToggleFolder: (relativePath: string) => void;
  onOpenFile: (relativePath: string) => void;
  onCreateEntry: (parentPath: string, type: "file" | "directory") => void;
  onRenameEntry: (node: FileNode) => void;
  onDeleteEntry: (node: FileNode) => void;
}

type FileTreeNodeProps = Omit<FileTreeProps, "nodes"> & { node: FileNode; level: number };

function FileTree(props: FileTreeProps) {
  return (
    <div className="tree-list">
      {props.nodes.map((node) => (
        <FileTreeNode key={node.relativePath} {...props} node={node} level={0} />
      ))}
    </div>
  );
}

function FileTreeNode({
  node,
  level,
  expandedFolders,
  selectedFile,
  busy,
  onToggleFolder,
  onOpenFile,
  onCreateEntry,
  onRenameEntry,
  onDeleteEntry
}: FileTreeNodeProps) {
  const isDirectory = node.type === "directory";
  const isExpanded = expandedFolders.has(node.relativePath);

  function stop(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
  }

  return (
    <div className="tree-node">
      <div className={selectedFile === node.relativePath ? "tree-row active" : "tree-row"} style={{ paddingLeft: 8 + level * 14 }}>
        <button
          className="tree-main"
          onClick={() => (isDirectory ? onToggleFolder(node.relativePath) : onOpenFile(node.relativePath))}
          title={node.relativePath}
          type="button"
        >
          {isDirectory ? (isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />) : <FileCode2 size={15} />}
          {isDirectory && <Folder size={15} />}
          <span>{node.name}</span>
        </button>
        <div className="tree-actions">
          {isDirectory && (
            <>
              <button onClick={(event) => { stop(event); onCreateEntry(node.relativePath, "file"); }} title="Thêm file" type="button">
                <FilePlus2 size={13} />
              </button>
              <button onClick={(event) => { stop(event); onCreateEntry(node.relativePath, "directory"); }} title="Thêm folder" type="button">
                <FolderPlus size={13} />
              </button>
            </>
          )}
          <button onClick={(event) => { stop(event); onRenameEntry(node); }} title="Đổi tên" type="button">
            <Pencil size={13} />
          </button>
          <button onClick={(event) => { stop(event); onDeleteEntry(node); }} disabled={busy === "file-action"} title="Xóa" type="button">
            <Trash2 size={13} />
          </button>
        </div>
      </div>
      {isDirectory && isExpanded && node.children?.length ? (
        <div className="tree-children">
          {node.children.map((child) => (
            <FileTreeNode
              key={child.relativePath}
              node={child}
              level={level + 1}
              expandedFolders={expandedFolders}
              selectedFile={selectedFile}
              busy={busy}
              onToggleFolder={onToggleFolder}
              onOpenFile={onOpenFile}
              onCreateEntry={onCreateEntry}
              onRenameEntry={onRenameEntry}
              onDeleteEntry={onDeleteEntry}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function GuideDetailPanel({
  busy,
  selectedGuideItem,
  selectedDetail,
  detailCache,
  activeDetailKey,
  selectedFile,
  onLoadPack,
  onSelectDetail,
  onOpenAnswerOverview,
  onCreateComment,
  answerOverviewCount,
  onCopy
}: {
  busy: string;
  selectedGuideItem: GuideItem | null;
  selectedDetail?: GuideDetail;
  detailCache: Record<string, GuideDetail>;
  activeDetailKey: string;
  selectedFile: string;
  onLoadPack: (item: GuideItem) => void;
  onSelectDetail: (key: string) => void;
  onOpenAnswerOverview: () => void;
  onCreateComment: () => void;
  answerOverviewCount: number;
  onCopy: (text: string, label?: string) => void;
}) {
  const optionKeys = selectedGuideItem
    ? DETAIL_PACK_VARIANTS.map((variant) => ({
        ...variant,
        key: detailKey(selectedGuideItem.id, variant.mode, variant.depth),
        available: Boolean(detailCache[detailKey(selectedGuideItem.id, variant.mode, variant.depth)])
      }))
    : [];
  const hasAnyDetail = optionKeys.some((option) => option.available);
  const hasFullPack = optionKeys.length > 0 && optionKeys.every((option) => option.available);
  const loadingPack = selectedGuideItem ? busy === `detail-pack:${selectedGuideItem.id}` : false;
  return (
    <>
      <div className="panel-title">
        <Lightbulb size={18} />
        <span>Chi tiết</span>
      </div>
      {selectedGuideItem ? (
        <>
          <div className="detail-summary-bar">
            <div>
              <strong>{selectedGuideItem.title}</strong>
              <small>{selectedGuideItem.summary}</small>
            </div>
            <button className="wide-button primary" onClick={() => onLoadPack(selectedGuideItem)} disabled={loadingPack || hasFullPack} type="button">
              {loadingPack ? <Loader2 className="spin" size={17} /> : <Sparkles size={17} />}
              {hasFullPack ? "Đã có trọn bộ" : hasAnyDetail ? "Tạo đủ 3 phần" : "Tạo trọn bộ chi tiết"}
            </button>
            <button className="wide-button" onClick={onOpenAnswerOverview} type="button">
              <BookOpen size={17} />
              Tổng đáp án ({answerOverviewCount})
            </button>
          </div>
          {hasAnyDetail ? (
            <div className="detail-tabs">
              {optionKeys.map((option) => (
                <button
                  key={option.key}
                  className={activeDetailKey === option.key ? "selected" : ""}
                  onClick={() => onSelectDetail(option.key)}
                  disabled={!option.available || loadingPack}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}
          {selectedDetail ? (
          <div className="detail-content">
            <div className="detail-heading-row">
              <div>
                <h2>{selectedGuideItem.title}</h2>
                <small>{selectedDetail.mode === "answer" ? "Đáp án tham khảo" : `Mức chi tiết ${selectedDetail.depth ?? 1}`}</small>
              </div>
              <div className="detail-actions">
                <button className="wide-button" onClick={() => onCopy(buildGuideDetailText(selectedGuideItem, selectedDetail), "Đã copy toàn bộ mục")} type="button">
                  <Clipboard size={17} />
                  Copy mục
                </button>
              </div>
            </div>
            <p>{selectedDetail.purpose}</p>
            <h3>Cách dùng</h3>
            <p>{selectedDetail.howToUse}</p>
            <h3>Kỹ thuật liên quan</h3>
            <ul>{selectedDetail.techniques.map((item) => <li key={item}>{item}</li>)}</ul>
            <div className="section-title-row">
              <h3>Khung comment</h3>
              <button onClick={() => onCopy(selectedDetail.commentSkeleton.join("\n"), "Đã copy comment")} disabled={selectedDetail.commentSkeleton.length === 0} type="button">
                <Clipboard size={15} />
                Copy comment
              </button>
            </div>
            <pre>{selectedDetail.commentSkeleton.join("\n")}</pre>
            <h3>Lưu ý</h3>
            <ul>{selectedDetail.caution.map((item) => <li key={item}>{item}</li>)}</ul>
            {selectedDetail.deeperHints?.length ? (
              <>
                <h3>Gợi ý sâu hơn</h3>
                <ul>{selectedDetail.deeperHints.map((item) => <li key={item}>{item}</li>)}</ul>
              </>
            ) : null}
            <h3>Ví dụ nhỏ</h3>
            <pre>{selectedDetail.tinyExample}</pre>
            {selectedDetail.completeCode ? (
              <>
                <div className="section-title-row">
                  <h3>Code hoàn chỉnh</h3>
                  <button onClick={() => onCopy(selectedDetail.completeCode ?? "", "Đã copy code")} type="button">
                    <Clipboard size={15} />
                    Copy code
                  </button>
                </div>
                <pre>{selectedDetail.completeCode}</pre>
                {selectedDetail.answerNotes?.length ? <ul>{selectedDetail.answerNotes.map((item) => <li key={item}>{item}</li>)}</ul> : null}
              </>
            ) : null}
            <h3>Bài luyện</h3>
            <ul>{selectedDetail.practiceTasks.map((item) => <li key={item}>{item}</li>)}</ul>
            <button className="wide-button" onClick={onCreateComment} disabled={!selectedFile} type="button">
              <FileCode2 size={17} />
              Tạo comment cho file đang mở
            </button>
          </div>
          ) : (
            <div className="empty-detail">
              <p className="muted">Bấm nút bên trên để tạo gợi ý chi tiết, gợi ý sâu hơn và đáp án cho mục này.</p>
            </div>
          )}
        </>
      ) : (
        <p className="muted">Chọn một mục hướng dẫn để xem chi tiết.</p>
      )}
    </>
  );
}

function AnswerOverviewPanel({
  entries,
  missingItems,
  onCopy
}: {
  entries: Array<{ item: GuideItem; detail: GuideDetail }>;
  missingItems: GuideItem[];
  onCopy: (text: string, label?: string) => void;
}) {
  return (
    <>
      <div className="panel-title">
        <BookOpen size={18} />
        <span>Tổng đáp án</span>
      </div>
      {entries.length === 0 ? (
        <div className="empty-detail">
          <p className="muted">Chưa có đáp án nào trong cache. Hãy dùng Tạo tất cả hoặc tạo trọn bộ chi tiết cho từng mục.</p>
        </div>
      ) : (
        <div className="detail-content answer-overview">
          <div className="detail-heading-row">
            <div>
              <h2>Toàn bộ đáp án đã lưu</h2>
              <small>{entries.length} mục có đáp án{missingItems.length ? ` · thiếu ${missingItems.length} mục` : ""}</small>
            </div>
            <button className="wide-button" onClick={() => onCopy(buildAnswerOverviewText(entries), "Đã copy tổng đáp án")} type="button">
              <Clipboard size={17} />
              Copy tất cả
            </button>
          </div>

          {missingItems.length ? (
            <div className="learning-note">
              <strong>Chưa đủ toàn bộ đáp án</strong>
              <p>Các mục chưa có đáp án: {missingItems.map((item) => item.title).join(", ")}.</p>
            </div>
          ) : null}

          {entries.map(({ item, detail }) => (
            <section className="answer-section" key={item.id}>
              <div className="detail-heading-row">
                <div>
                  <h3>{item.order}. {item.title}</h3>
                  <small>{detail.purpose}</small>
                </div>
                <button className="wide-button" onClick={() => onCopy(buildGuideDetailText(item, detail), "Đã copy đáp án mục")} type="button">
                  <Clipboard size={15} />
                  Copy mục
                </button>
              </div>
              <div className="section-title-row">
                <h3>Comment hướng dẫn</h3>
                <button onClick={() => onCopy(detail.commentSkeleton.join("\n"), "Đã copy comment")} disabled={detail.commentSkeleton.length === 0} type="button">
                  <Clipboard size={15} />
                  Copy comment
                </button>
              </div>
              <pre>{detail.commentSkeleton.join("\n") || "Chưa có comment hướng dẫn."}</pre>
              <div className="section-title-row">
                <h3>Code hoàn chỉnh</h3>
                <button onClick={() => onCopy(detail.completeCode ?? detail.tinyExample, "Đã copy code")} disabled={!detail.completeCode && !detail.tinyExample} type="button">
                  <Clipboard size={15} />
                  Copy code
                </button>
              </div>
              <pre>{detail.completeCode || detail.tinyExample || "Chưa có code hoàn chỉnh cho mục này."}</pre>
              {detail.answerNotes?.length ? <ul>{detail.answerNotes.map((note) => <li key={note}>{note}</li>)}</ul> : null}
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function SkillDetail({ skill, onConfirm }: { skill: Skill; onConfirm: (status: Skill["status"]) => void }) {
  return (
    <>
      <div className="panel-title">
        <BookOpen size={18} />
        <span>Kỹ thuật</span>
      </div>
      <div className="detail-content">
        <div className="detail-heading-row">
          <div>
            <h2>{skill.name}</h2>
            <small>{skill.category} · {statusLabel(skill.status)}</small>
          </div>
          <div className="status-row">
            <button className={skill.status === "known" ? "selected" : ""} onClick={() => onConfirm("known")} type="button">Đã biết</button>
            <button className={skill.status === "learning" ? "selected" : ""} onClick={() => onConfirm("learning")} type="button">Đang học</button>
            <button className={skill.status === "unknown" ? "selected" : ""} onClick={() => onConfirm("unknown")} type="button">Chưa biết</button>
          </div>
        </div>
        <div className="learning-note">
          <strong>Cách app hiểu kỹ thuật này</strong>
          <p>
            Thông tin bên dưới được lấy từ hồ sơ kỹ thuật lưu trong SQLite. AI tạo hoặc bổ sung thẻ kỹ thuật khi bạn tạo hướng dẫn,
            mở gợi ý chi tiết hoặc phân tích code; app không tự tìm kiếm internet khi bạn chỉ bấm vào kỹ thuật.
          </p>
          <p>
            Trạng thái học là do bạn chọn bằng ba nút bên trên. Mặc định kỹ thuật mới do AI đề xuất sẽ là <strong>Chưa biết</strong>.
          </p>
        </div>
        <h3>Định nghĩa</h3>
        <p>{skill.definition || "Chưa có định nghĩa."}</p>
        <h3>Dùng khi nào</h3>
        <p>{skill.usage || "Chưa có hướng dẫn sử dụng."}</p>
        <h3>Cách code / ví dụ</h3>
        <pre>{skill.example || "Chưa có ví dụ."}</pre>
        <h3>Lỗi thường gặp</h3>
        <p>{skill.pitfalls || "Chưa có lưu ý."}</p>
        <h3>Bài tập liên quan</h3>
        <p>{skill.practice || "Chưa có bài tập."}</p>
        {skill.notes ? (
          <>
            <h3>Ghi chú của bạn</h3>
            <p>{skill.notes}</p>
          </>
        ) : null}
      </div>
    </>
  );
}
