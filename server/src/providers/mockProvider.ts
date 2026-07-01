import { buildCommentPreview } from "../fileSystem.js";
import { detectStack } from "../language.js";
import type { AiProvider, CodeReviewResult, GuideDetail, GuideItem, SkillCardInput } from "../types.js";

export class MockProvider implements AiProvider {
  async createGuide(input: Parameters<AiProvider["createGuide"]>[0]) {
    const stack = detectStack(input.goal, input.currentFile, input.currentCode);
    const isJava = stack.includes("Java") || stack.includes("OOP");
    const items: GuideItem[] = isJava
      ? [
          {
            id: "java-class-comment",
            title: "Khai báo lớp",
            summary: "Tạo comment nhiệm vụ trước, sau đó bạn tự khai báo class đúng tên file.",
            kind: "step",
            suggestedFile: input.currentFile,
            order: 1
          },
          {
            id: "java-fields",
            title: "Khai báo thuộc tính",
            summary: "Liệt kê dữ liệu object cần giữ và đặt private để luyện đóng gói.",
            kind: "concept",
            suggestedFile: input.currentFile,
            order: 2
          },
          {
            id: "java-constructor",
            title: "Hàm khởi tạo Constructor",
            summary: "Nhận dữ liệu ban đầu, gán vào thuộc tính và kiểm tra điều kiện cần thiết.",
            kind: "concept",
            suggestedFile: input.currentFile,
            order: 3
          },
          {
            id: "java-getter-setter",
            title: "Getter và Setter",
            summary: "Tạo hàm đọc/sửa dữ liệu private, thêm validation ở setter.",
            kind: "concept",
            suggestedFile: input.currentFile,
            order: 4
          },
          {
            id: "java-manager",
            title: "Class quản lý danh sách",
            summary: "Tách logic danh sách khỏi object đơn lẻ để code rõ trách nhiệm.",
            kind: "file",
            suggestedFile: "StudentManager.java",
            order: 5
          }
        ]
      : [
          {
            id: "project-shape",
            title: "Xác định cấu trúc project",
            summary: "Chia project thành UI, logic, dữ liệu và kiểm tra lỗi trước khi code.",
            kind: "step",
            order: 1
          },
          {
            id: "data-model",
            title: "Thiết kế dữ liệu",
            summary: "Xác định state/schema/entity cần có để tính năng không bị rối.",
            kind: "concept",
            order: 2
          },
          {
            id: "core-flow",
            title: "Luồng xử lý chính",
            summary: "Viết luồng nhỏ nhất chạy được, sau đó mới thêm nhánh phụ.",
            kind: "feature",
            order: 3
          },
          {
            id: "error-states",
            title: "Trạng thái lỗi và loading",
            summary: "Thêm cách báo lỗi, dữ liệu rỗng và thao tác đang xử lý.",
            kind: "feature",
            order: 4
          },
          {
            id: "practice-loop",
            title: "Bài luyện nhỏ",
            summary: "Tách từng kỹ thuật lạ thành bài tập ngắn để nhớ lâu hơn.",
            kind: "step",
            order: 5
          }
        ];

    return {
      goal: input.goal,
      detectedStack: stack,
      items,
      suggestedSkills: isJava ? javaSkills() : genericSkills()
    };
  }

  async getGuideDetail(input: Parameters<AiProvider["getGuideDetail"]>[0]) {
    const detail = detailForItem(input.item, input.goal);
    return {
      detail,
      suggestedSkills: detail.techniques.map((name) => ({
        name,
        category: input.item.kind,
        definition: `Kỹ thuật liên quan tới ${input.item.title}.`,
        usage: "Dùng khi triển khai phần này trong project thật.",
        example: "Viết ví dụ nhỏ trước khi ghép vào project.",
        pitfalls: "Đừng viết quá nhiều logic một lần; kiểm tra sau từng bước.",
        practice: `Tạo một bài nhỏ chỉ luyện ${name}.`
      }))
    };
  }

  async analyzeCode(input: Parameters<AiProvider["analyzeCode"]>[0]): Promise<CodeReviewResult> {
    return {
      warnings: [
        ...input.localResult.warnings,
        {
          severity: "info",
          title: "Mock deep check",
          message: "Mock provider đang mô phỏng kiểm tra sâu. Bật OpenAI provider để nhận phân tích theo code thật.",
          suggestion: "Dùng cảnh báo local trước, sau đó kiểm tra lại bằng API khi đã có key."
        }
      ],
      nextSteps: input.localResult.nextSteps,
      suggestedSkills: input.localResult.suggestedSkills
    };
  }

  async createCommentPreview(input: Parameters<AiProvider["createCommentPreview"]>[0]) {
    return buildCommentPreview(input.relativePath, input.code, input.guideText);
  }
}

function detailForItem(item: GuideItem, goal: string): GuideDetail {
  const isConstructor = item.id.includes("constructor");
  const isGetterSetter = item.id.includes("getter");
  const isClass = item.id.includes("class");

  if (isClass) {
    return {
      itemId: item.id,
      purpose: "Phần này giúp bạn xác định class đại diện cho đối tượng nào trong bài.",
      howToUse: "Trước khi viết class thật, hãy ghi comment Khai báo lớp, mô tả class dùng để làm gì, rồi mới tự viết cú pháp.",
      techniques: ["Class", "Object", "Naming"],
      caution: ["Tên class Java public nên khớp tên file.", "Không nhét logic quản lý danh sách vào class chỉ đại diện một object."],
      commentSkeleton: [
        "// 1. Khai báo lớp",
        "// Class này đại diện cho đối tượng nào?",
        "// Gợi ý cú pháp tổng quát: public class TenLop { ... }"
      ],
      tinyExample: "// Khai báo lớp\n// Tạo class đại diện cho một Student, chưa viết logic danh sách ở đây.",
      practiceTasks: ["Tạo comment Khai báo lớp cho Student.", "Giải thích bằng lời class Student chịu trách nhiệm gì."]
    };
  }

  if (isConstructor) {
    return {
      itemId: item.id,
      purpose: "Constructor giúp object có dữ liệu ban đầu ngay khi được tạo bằng new.",
      howToUse: "Đặt tên constructor giống tên class, không viết kiểu trả về, nhận tham số và gán vào thuộc tính bằng this.",
      techniques: ["Constructor", "this", "Validation"],
      caution: ["Constructor không có void.", "Chỉ kiểm tra dữ liệu thật sự cần để object hợp lệ."],
      commentSkeleton: [
        "// 3. Hàm khởi tạo Constructor",
        "// Constructor được gọi khi tạo object bằng từ khóa new",
        "// Gán từng tham số vào thuộc tính tương ứng bằng this"
      ],
      tinyExample: "// Hàm khởi tạo Constructor\n// TenLop(thamSo) { this.thuocTinh = thamSo; }",
      practiceTasks: ["Viết constructor nhận 2 tham số.", "Tự giải thích vì sao constructor không có void."]
    };
  }

  if (isGetterSetter) {
    return {
      itemId: item.id,
      purpose: "Getter/Setter cho phép đọc và sửa dữ liệu private có kiểm soát.",
      howToUse: "Getter trả về thuộc tính. Setter nhận giá trị mới, kiểm tra điều kiện rồi mới gán.",
      techniques: ["Encapsulation", "Getter", "Setter"],
      caution: ["Không tạo setter nếu thuộc tính không nên bị sửa.", "Setter cho điểm, tuổi, số lượng nên có validation."],
      commentSkeleton: [
        "// 4. Getter",
        "// Dùng để lấy giá trị thuộc tính private",
        "// 5. Setter",
        "// Dùng để thay đổi thuộc tính private sau khi kiểm tra hợp lệ"
      ],
      tinyExample: "// Getter trả dữ liệu\n// Setter kiểm tra dữ liệu trước khi gán",
      practiceTasks: ["Tạo getter cho name.", "Tạo setter cho score và chặn điểm ngoài 0-10."]
    };
  }

  return {
    itemId: item.id,
    purpose: `Phần này giúp bạn triển khai mục "${item.title}" cho mục tiêu: ${goal}.`,
    howToUse: "Đọc summary, viết comment nhiệm vụ, tạo dữ liệu nhỏ nhất trước rồi kiểm tra sau từng bước.",
    techniques: ["Task breakdown", "Validation", "Incremental coding"],
    caution: ["Đừng mở rộng UI khi logic chính chưa chạy.", "Đừng để một file chịu quá nhiều trách nhiệm."],
    commentSkeleton: [
      `// ${item.order}. ${item.title}`,
      "// Phần này cần làm gì?",
      "// Dữ liệu vào/ra là gì?",
      "// Kiểm tra lỗi nào trước khi viết tiếp?"
    ],
    tinyExample: "// Viết comment mục tiêu nhỏ\n// Sau đó triển khai 3-5 dòng và kiểm tra ngay.",
    practiceTasks: ["Viết phiên bản nhỏ nhất của phần này.", "Tự tạo 2 case đúng và 1 case lỗi để kiểm tra."]
  };
}

function javaSkills(): SkillCardInput[] {
  return [
    {
      name: "Class và Object",
      category: "OOP",
      definition: "Class là bản thiết kế, object là thực thể được tạo từ class.",
      usage: "Dùng để mô hình hóa đối tượng trong bài như Student, Product, Account.",
      example: "Student s = new Student(...);",
      pitfalls: "Không đặt quá nhiều trách nhiệm vào một class.",
      practice: "Tạo class Book với title và author."
    },
    {
      name: "Constructor",
      category: "OOP",
      definition: "Hàm khởi tạo chạy khi tạo object mới.",
      usage: "Gán dữ liệu ban đầu cho thuộc tính.",
      example: "TenLop(thamSo) { this.field = thamSo; }",
      pitfalls: "Constructor không có kiểu trả về.",
      practice: "Viết constructor cho Student."
    }
  ];
}

function genericSkills(): SkillCardInput[] {
  return [
    {
      name: "Task breakdown",
      category: "Workflow",
      definition: "Chia mục tiêu lớn thành các bước nhỏ có thể kiểm tra.",
      usage: "Dùng trước khi code web, app, game hoặc bài tập.",
      example: "UI -> state -> action -> validation -> lưu dữ liệu.",
      pitfalls: "Chia quá lớn sẽ khó biết lỗi nằm ở đâu.",
      practice: "Chia một todo app thành 5 bước nhỏ."
    }
  ];
}
