import Editor from "@monaco-editor/react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronRight,
  FileCode2,
  FolderOpen,
  Lightbulb,
  Loader2,
  Play,
  Save,
  SearchCode,
  Settings,
  Sparkles
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import type {
  AppSettings,
  CodeReviewResult,
  CommentPreview,
  FileNode,
  GuideDetail,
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

function flattenFiles(nodes: FileNode[]): FileNode[] {
  return nodes.flatMap((node) => (node.type === "directory" ? flattenFiles(node.children ?? []) : [node]));
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [projectPath, setProjectPath] = useState("");
  const [files, setFiles] = useState<FileNode[]>([]);
  const [selectedFile, setSelectedFile] = useState("");
  const [code, setCode] = useState("");
  const [savedCode, setSavedCode] = useState("");
  const [goal, setGoal] = useState("");
  const [guide, setGuide] = useState<GuideSession | null>(null);
  const [selectedGuideItem, setSelectedGuideItem] = useState<GuideItem | null>(null);
  const [details, setDetails] = useState<Record<string, GuideDetail>>({});
  const [review, setReview] = useState<CodeReviewResult | null>(null);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [preview, setPreview] = useState<CommentPreview | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const autoTimer = useRef<number | null>(null);

  const flatFiles = useMemo(() => flattenFiles(files), [files]);
  const hasUnsavedChanges = selectedFile.length > 0 && code !== savedCode;

  useEffect(() => {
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
      const [loadedSettings, loadedSkills] = await Promise.all([api.getSettings(), api.getSkills()]);
      setSettings({ ...DEFAULT_SETTINGS, ...loadedSettings });
      setProjectPath(loadedSettings.currentProjectPath ?? "");
      setSkills(loadedSkills.skills);
      if (loadedSettings.currentProjectPath) {
        const tree = await api.listFiles();
        setFiles(tree.files);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tải cấu hình");
    }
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
      setMessage(`Đã mở ${project.name}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể mở folder");
    } finally {
      setBusy("");
    }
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

  async function updateSettings(patch: Partial<AppSettings>) {
    try {
      const updated = await api.updateSettings(patch);
      setSettings({ ...DEFAULT_SETTINGS, ...updated });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể lưu setting");
    }
  }

  async function createGuide() {
    if (!goal.trim()) return;
    setBusy("guide");
    try {
      const nextGuide = await api.createGuide(goal.trim(), selectedFile, code);
      setGuide(nextGuide);
      setSelectedGuideItem(nextGuide.items[0] ?? null);
      setDetails({});
      setMessage("Đã tạo hướng dẫn tổng quát");
      await refreshSkills();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tạo guide");
    } finally {
      setBusy("");
    }
  }

  async function loadDetail(item: GuideItem) {
    if (!guide) return;
    setSelectedGuideItem(item);
    if (details[item.id]) return;
    setBusy(`detail:${item.id}`);
    try {
      const detail = await api.getGuideDetail(guide.id, item.id, goal, code);
      setDetails((current) => ({ ...current, [item.id]: detail }));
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
        goal,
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
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể thêm kỹ năng");
    }
  }

  async function createCommentPreview() {
    if (!selectedFile || !selectedGuideItem) return;
    const detail = details[selectedGuideItem.id];
    setBusy("comment-preview");
    try {
      const nextPreview = await api.createCommentPreview({
        relativePath: selectedFile,
        goal,
        guideText: detail
          ? [detail.purpose, detail.howToUse, ...detail.commentSkeleton].join("\n")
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

  const selectedDetail = selectedGuideItem ? details[selectedGuideItem.id] : undefined;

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
          <Settings size={18} />
        </div>
      </header>

      <main className="workspace-grid">
        <aside className="panel explorer-panel">
          <div className="panel-title">
            <FolderOpen size={18} />
            <span>Project</span>
          </div>
          <div className="folder-row">
            <input
              value={projectPath}
              onChange={(event) => setProjectPath(event.target.value)}
              placeholder="D:\\Ninh\\Projects\\TenProject"
            />
            <button className="icon-button primary" onClick={() => void openProject()} disabled={busy === "open-project"}>
              {busy === "open-project" ? <Loader2 className="spin" size={17} /> : <FolderOpen size={17} />}
            </button>
          </div>
          <div className="file-list">
            {flatFiles.length === 0 ? (
              <p className="muted">Chưa có file được nạp.</p>
            ) : (
              flatFiles.map((file) => (
                <button
                  key={file.relativePath}
                  className={file.relativePath === selectedFile ? "file-row active" : "file-row"}
                  onClick={() => void openFile(file.relativePath)}
                  title={file.relativePath}
                >
                  <FileCode2 size={15} />
                  <span>{file.relativePath}</span>
                </button>
              ))
            )}
          </div>
        </aside>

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
          <button className="wide-button primary" onClick={() => void createGuide()} disabled={busy === "guide"}>
            {busy === "guide" ? <Loader2 className="spin" size={17} /> : <Play size={17} />}
            Tạo hướng dẫn
          </button>

          <div className="guide-list">
            {guide?.items.map((item) => (
              <button
                key={item.id}
                className={selectedGuideItem?.id === item.id ? "guide-item active" : "guide-item"}
                onClick={() => void loadDetail(item)}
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

        <section className="panel editor-panel">
          <div className="editor-toolbar">
            <div>
              <strong>{selectedFile || "Chưa chọn file"}</strong>
              <span>{languageFromPath(selectedFile)}</span>
            </div>
            <div className="toolbar-actions">
              <button className="icon-button" onClick={() => void saveFile()} disabled={!hasUnsavedChanges || busy === "save"} title="Save">
                {busy === "save" ? <Loader2 className="spin" size={17} /> : <Save size={17} />}
              </button>
              <button className="icon-button" onClick={() => void analyze(false)} disabled={!code.trim()} title="Analyze">
                <SearchCode size={17} />
              </button>
              <button className="icon-button primary" onClick={() => void analyze(true)} disabled={!code.trim()} title="Deep check">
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
          <div className="skill-list">
            {review?.suggestedSkills.map((skill) => (
              <div className="skill-item suggested" key={skill.name}>
                <strong>{skill.name}</strong>
                <p>{skill.definition}</p>
                <div className="status-row">
                  <button onClick={() => void addSuggestedSkill(skill, "known")}>Đã biết</button>
                  <button onClick={() => void addSuggestedSkill(skill, "learning")}>Đang học</button>
                  <button onClick={() => void addSuggestedSkill(skill, "unknown")}>Chưa biết</button>
                </div>
              </div>
            ))}
            {skills.map((skill) => (
              <div className="skill-item" key={skill.id}>
                <strong>{skill.name}</strong>
                <p>{skill.definition}</p>
                <small>{skill.category}</small>
                <div className="status-row">
                  <button className={skill.status === "known" ? "selected" : ""} onClick={() => void confirmSkill(skill, "known")}>
                    Đã biết
                  </button>
                  <button className={skill.status === "learning" ? "selected" : ""} onClick={() => void confirmSkill(skill, "learning")}>
                    Đang học
                  </button>
                  <button className={skill.status === "unknown" ? "selected" : ""} onClick={() => void confirmSkill(skill, "unknown")}>
                    Chưa biết
                  </button>
                </div>
              </div>
            ))}
          </div>
        </aside>

        <section className="panel detail-panel">
          <div className="panel-title">
            <Lightbulb size={18} />
            <span>Chi tiết</span>
          </div>
          {selectedGuideItem ? (
            selectedDetail ? (
              <div className="detail-content">
                <h2>{selectedGuideItem.title}</h2>
                <p>{selectedDetail.purpose}</p>
                <h3>Cách dùng</h3>
                <p>{selectedDetail.howToUse}</p>
                <h3>Kỹ thuật liên quan</h3>
                <ul>{selectedDetail.techniques.map((item) => <li key={item}>{item}</li>)}</ul>
                <h3>Khung comment</h3>
                <pre>{selectedDetail.commentSkeleton.join("\n")}</pre>
                <h3>Lưu ý</h3>
                <ul>{selectedDetail.caution.map((item) => <li key={item}>{item}</li>)}</ul>
                <h3>Ví dụ nhỏ</h3>
                <pre>{selectedDetail.tinyExample}</pre>
                <h3>Bài luyện</h3>
                <ul>{selectedDetail.practiceTasks.map((item) => <li key={item}>{item}</li>)}</ul>
                <button className="wide-button" onClick={() => void createCommentPreview()} disabled={!selectedFile}>
                  <FileCode2 size={17} />
                  Tạo comment cho file đang mở
                </button>
              </div>
            ) : (
              <button className="wide-button primary" onClick={() => void loadDetail(selectedGuideItem)}>
                {busy === `detail:${selectedGuideItem.id}` ? <Loader2 className="spin" size={17} /> : <ChevronRight size={17} />}
                Gợi ý chi tiết hơn
              </button>
            )
          ) : (
            <p className="muted">Chọn một mục hướng dẫn để xem chi tiết.</p>
          )}
        </section>
      </main>

      {preview && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>Preview comment</h2>
            <p>{preview.relativePath} - dòng {preview.insertionLine}</p>
            <pre>{preview.preview}</pre>
            <div className="modal-actions">
              <button onClick={() => setPreview(null)}>Hủy</button>
              <button className="primary" onClick={() => void applyComment()}>
                <Check size={17} />
                Chèn comment
              </button>
            </div>
          </div>
        </div>
      )}

      {message && (
        <button className="toast" onClick={() => setMessage("")}>
          {message}
        </button>
      )}
    </div>
  );
}
