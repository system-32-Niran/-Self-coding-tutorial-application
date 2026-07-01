import path from "node:path";
import type { CodeReviewResult, ReviewWarning, SkillCardInput } from "./types.js";

export function analyzeLocally(input: { code: string; relativePath?: string; goal?: string }): CodeReviewResult {
  const warnings: ReviewWarning[] = [];
  const suggestedSkills = detectSkills(input);
  const code = input.code;
  const relativePath = input.relativePath ?? "";

  if (!code.trim()) {
    warnings.push({
      severity: "warning",
      title: "File đang trống",
      message: "Bạn nên bắt đầu bằng comment khung hoặc cấu trúc tối thiểu trước khi viết logic.",
      suggestion: "Tạo các comment nhiệm vụ chính, sau đó triển khai từng phần nhỏ."
    });
  }

  if (relativePath.endsWith(".java")) {
    warnings.push(...analyzeJava(code, relativePath));
  }

  if (/\bfetch\s*\(/.test(code) && !/try\s*{/.test(code)) {
    warnings.push({
      severity: "info",
      title: "Thiếu xử lý lỗi API",
      message: "Code có gọi fetch nhưng chưa thấy khối try/catch hoặc nhánh xử lý lỗi rõ ràng.",
      suggestion: "Thêm trạng thái loading, error và xử lý response không thành công."
    });
  }

  if ((relativePath.endsWith(".tsx") || relativePath.endsWith(".jsx")) && code.includes("useEffect") && !code.includes("return")) {
    warnings.push({
      severity: "info",
      title: "Kiểm tra cleanup",
      message: "Component có useEffect. Nếu effect tạo timer, listener hoặc request dài, bạn cần cleanup.",
      suggestion: "Thêm return cleanup khi effect có side effect cần hủy."
    });
  }

  return {
    warnings,
    nextSteps: buildNextSteps(input, warnings),
    suggestedSkills
  };
}

function analyzeJava(code: string, relativePath: string): ReviewWarning[] {
  const warnings: ReviewWarning[] = [];
  const className = path.basename(relativePath, ".java");

  if (!new RegExp(`\\bclass\\s+${className}\\b`).test(code)) {
    warnings.push({
      severity: "warning",
      title: "Tên class có thể chưa khớp tên file",
      message: `File ${relativePath} nên có class chính tên ${className}.`,
      suggestion: "Trước khi viết thuộc tính/hàm, tạo comment Khai báo lớp rồi khai báo class đúng tên file."
    });
  }

  if (/\bpublic\s+void\s+[A-Z]\w*\s*\(/.test(code)) {
    warnings.push({
      severity: "danger",
      title: "Constructor không được có void",
      message: "Một hàm có tên viết hoa giống constructor nhưng lại có kiểu trả về void.",
      suggestion: "Constructor phải trùng tên class và không có kiểu trả về."
    });
  }

  if (/\bclass\s+\w+/.test(code) && !/\bprivate\b/.test(code)) {
    warnings.push({
      severity: "info",
      title: "Thiếu đóng gói dữ liệu",
      message: "Class đã được khai báo nhưng chưa thấy thuộc tính private.",
      suggestion: "Thêm comment Khai báo thuộc tính, sau đó khai báo field private và getter/setter cần thiết."
    });
  }

  return warnings;
}

function buildNextSteps(input: { code: string; relativePath?: string; goal?: string }, warnings: ReviewWarning[]) {
  if (warnings.length > 0) {
    return warnings.slice(0, 3).map((warning) => warning.suggestion);
  }
  if (input.relativePath?.endsWith(".java")) {
    return ["Viết comment khung cho phần tiếp theo", "Thêm getter/setter có kiểm tra dữ liệu nếu cần", "Tạo dữ liệu mẫu để tự kiểm tra class"];
  }
  return ["Chọn một tính năng nhỏ", "Viết trạng thái dữ liệu trước", "Thêm xử lý lỗi trước khi mở rộng UI"];
}

function detectSkills(input: { code: string; relativePath?: string; goal?: string }): SkillCardInput[] {
  const text = `${input.goal ?? ""} ${input.relativePath ?? ""} ${input.code}`.toLowerCase();
  const skills: SkillCardInput[] = [];

  if (text.includes("constructor") || text.includes("new ") || input.relativePath?.endsWith(".java")) {
    skills.push({
      name: "Constructor",
      category: "OOP",
      definition: "Hàm khởi tạo được gọi khi tạo object mới.",
      usage: "Dùng để gán dữ liệu ban đầu cho object và đảm bảo object ở trạng thái hợp lệ.",
      example: "TenLop(thamSo) { this.thuocTinh = thamSo; }",
      pitfalls: "Không viết kiểu trả về cho constructor, kể cả void.",
      practice: "Tạo class Student có constructor nhận name và score."
    });
  }

  if (text.includes("private") || input.relativePath?.endsWith(".java")) {
    skills.push({
      name: "Getter và Setter",
      category: "OOP",
      definition: "Getter lấy dữ liệu private, setter thay đổi dữ liệu private có kiểm soát.",
      usage: "Dùng để bảo vệ dữ liệu và thêm validation khi cập nhật giá trị.",
      example: "getName() trả về name; setScore(score) kiểm tra điểm trước khi gán.",
      pitfalls: "Không dùng setter để gán dữ liệu sai miền giá trị.",
      practice: "Viết setter cho averageScore và chỉ nhận điểm từ 0 đến 10."
    });
  }

  if (text.includes("react") || input.relativePath?.endsWith(".tsx")) {
    skills.push({
      name: "Component State",
      category: "React",
      definition: "State là dữ liệu thay đổi làm UI render lại.",
      usage: "Dùng useState cho dữ liệu người dùng nhập, trạng thái loading và lỗi.",
      example: "const [value, setValue] = useState('');",
      pitfalls: "Không sửa state trực tiếp; luôn gọi hàm setState.",
      practice: "Tạo input tìm kiếm và lọc danh sách theo state."
    });
  }

  return dedupe(skills);
}

function dedupe(skills: SkillCardInput[]) {
  return [...new Map(skills.map((skill) => [skill.name, skill])).values()];
}
