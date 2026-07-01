import Editor from "@monaco-editor/react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  History,
  Lightbulb,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Search,
  SearchCode,
  Settings,
  Sparkles,
  Trash2,
  User,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MouseEvent } from "react";
import { api } from "./api";
import type {
  AppSettings,
  CodeReviewResult,
  CommentPreview,
  FileNode,
  GuideDetail,
  GuideDetailMode,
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
type DetailView = "guide" | "skill";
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
  const [guide, setGuide] = useState<GuideSession | null>(null);
  const [guideSessions, setGuideSessions] = useState<GuideSession[]>([]);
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

  const hasUnsavedChanges = selectedFile.length > 0 && code !== savedCode;
  const selectedDetail = activeDetailKey ? detailCache[activeDetailKey] : undefined;
  const activeGoal = guide?.goal ?? goal;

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
      const nextGuide = await api.createGuide(goal.trim(), selectedFile, code);
      setGuide(nextGuide);
      setSelectedGuideItem(nextGuide.items[0] ?? null);
      setDetailCache({});
      setActiveDetailKey("");
      setDetailView("guide");
      setMessage("Đã tạo hướng dẫn tổng quát");
      await Promise.all([refreshSkills(), refreshGuideSessions()]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tạo guide");
    } finally {
      setBusy("");
    }
  }

  async function loadGuideSession(sessionId: number) {
    setBusy(`session:${sessionId}`);
    try {
      const session = await api.getGuideSession(sessionId);
      setGuide(session);
      setGoal(session.goal);
      setSelectedGuideItem(session.items[0] ?? null);
      setDetailCache({});
      setActiveDetailKey("");
      setDetailView("guide");
      setMessage("Đã mở lại phiên hướng dẫn");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể mở phiên hướng dẫn");
    } finally {
      setBusy("");
    }
  }

  async function loadDetail(item: GuideItem, mode: GuideDetailMode = "detail", depth = 1) {
    if (!guide) return;
    const key = detailKey(item.id, mode, depth);
    setSelectedGuideItem(item);
    setDetailView("guide");

    if (detailCache[key]) {
      setActiveDetailKey(key);
      return;
    }

    setActiveDetailKey("");
    setBusy(`detail:${item.id}:${mode}:${depth}`);
    try {
      const detail = await api.getGuideDetail(guide.id, item.id, guide.goal, code, { mode, depth });
      setDetailCache((current) => ({ ...current, [key]: detail }));
      setActiveDetailKey(key);
      await refreshSkills();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tải chi tiết");
    } finally {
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
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể thêm kỹ năng");
    }
  }

  function openSkill(skill: Skill) {
    setSelectedSkill(skill);
    setDetailView("skill");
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
            <button className="wide-button primary" onClick={() => void createGuide()} disabled={busy === "guide"} type="button">
              {busy === "guide" ? <Loader2 className="spin" size={17} /> : <Play size={17} />}
              Tạo hướng dẫn
            </button>

            <div className="panel-title compact">
              <History size={17} />
              <span>Phiên gần đây</span>
            </div>
            <div className="guide-history">
              {guideSessions.length === 0 ? (
                <p className="muted">Chưa có phiên hướng dẫn.</p>
              ) : (
                guideSessions.slice(0, 6).map((session) => (
                  <button
                    key={session.id}
                    className={guide?.id === session.id ? "history-item active" : "history-item"}
                    onClick={() => void loadGuideSession(session.id)}
                    type="button"
                  >
                    <strong>{session.goal}</strong>
                    <small>{formatDate(session.createdAt)}</small>
                  </button>
                ))
              )}
            </div>

            <div className="guide-list">
              {guide?.items.map((item) => (
                <button
                  key={item.id}
                  className={selectedGuideItem?.id === item.id && detailView === "guide" ? "guide-item active" : "guide-item"}
                  onClick={() => void loadDetail(item)}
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
          <section className="panel detail-panel">
            {detailView === "skill" && selectedSkill ? (
              <SkillDetail skill={selectedSkill} onConfirm={(status) => void confirmSkill(selectedSkill, status)} />
            ) : (
              <GuideDetailPanel
                busy={busy}
                selectedGuideItem={selectedGuideItem}
                selectedDetail={selectedDetail}
                selectedFile={selectedFile}
                onLoadDetail={(item) => void loadDetail(item)}
                onLoadMore={(item, depth) => void loadDetail(item, "more", depth)}
                onLoadAnswer={(item, depth) => void loadDetail(item, "answer", depth)}
                onCreateComment={() => void createCommentPreview()}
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
  selectedFile,
  onLoadDetail,
  onLoadMore,
  onLoadAnswer,
  onCreateComment
}: {
  busy: string;
  selectedGuideItem: GuideItem | null;
  selectedDetail?: GuideDetail;
  selectedFile: string;
  onLoadDetail: (item: GuideItem) => void;
  onLoadMore: (item: GuideItem, depth: number) => void;
  onLoadAnswer: (item: GuideItem, depth: number) => void;
  onCreateComment: () => void;
}) {
  const nextDepth = (selectedDetail?.depth ?? 1) + 1;
  return (
    <>
      <div className="panel-title">
        <Lightbulb size={18} />
        <span>Chi tiết</span>
      </div>
      {selectedGuideItem ? (
        selectedDetail ? (
          <div className="detail-content">
            <div className="detail-heading-row">
              <div>
                <h2>{selectedGuideItem.title}</h2>
                <small>{selectedDetail.mode === "answer" ? "Đáp án tham khảo" : `Mức chi tiết ${selectedDetail.depth ?? 1}`}</small>
              </div>
              <div className="detail-actions">
                <button className="wide-button" onClick={() => onLoadMore(selectedGuideItem, nextDepth)} type="button">
                  {busy === `detail:${selectedGuideItem.id}:more:${nextDepth}` ? <Loader2 className="spin" size={17} /> : <ChevronDown size={17} />}
                  Gợi ý sâu hơn
                </button>
                <button className="wide-button danger-lite" onClick={() => onLoadAnswer(selectedGuideItem, selectedDetail.depth ?? 1)} type="button">
                  Đáp án
                </button>
              </div>
            </div>
            <p>{selectedDetail.purpose}</p>
            <h3>Cách dùng</h3>
            <p>{selectedDetail.howToUse}</p>
            <h3>Kỹ thuật liên quan</h3>
            <ul>{selectedDetail.techniques.map((item) => <li key={item}>{item}</li>)}</ul>
            <h3>Khung comment</h3>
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
                <h3>Code hoàn chỉnh</h3>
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
          <button className="wide-button primary" onClick={() => onLoadDetail(selectedGuideItem)} type="button">
            {busy === `detail:${selectedGuideItem.id}:detail:1` ? <Loader2 className="spin" size={17} /> : <ChevronRight size={17} />}
            Gợi ý chi tiết
          </button>
        )
      ) : (
        <p className="muted">Chọn một mục hướng dẫn để xem chi tiết.</p>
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
