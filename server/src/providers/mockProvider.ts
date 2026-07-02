import { buildCommentPreview } from "../fileSystem.js";
import { detectStack } from "../language.js";
import type { AiProvider, CodeReviewResult, GuideDetail, GuideDetailMode, GuideItem, SkillCardInput } from "../types.js";

export class MockProvider implements AiProvider {
  async createGuide(input: Parameters<AiProvider["createGuide"]>[0]) {
    const projectText = [
      input.currentCode,
      ...(input.projectContext?.fileTree ?? []),
      ...(input.projectContext?.files.map((file) => `${file.relativePath}\n${file.contentSample}`) ?? [])
    ].join("\n");
    const stack = Array.from(new Set([
      ...detectStack(input.goal, input.currentFile, [input.currentCode, projectText].filter(Boolean).join("\n")),
      ...stackFromProjectContext(input.projectContext?.fileTree ?? [])
    ]));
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
      suggestedSkills: mergeSkills(isJava ? javaSkills() : genericSkills(), projectSkills(input.projectContext?.fileTree ?? [], projectText))
    };
  }

  async getGuideDetail(input: Parameters<AiProvider["getGuideDetail"]>[0]) {
    const detail = applyDetailMode(
      detailForItem(input.item, input.goal),
      input.item,
      input.goal,
      input.depth ?? 1,
      input.mode ?? "detail"
    );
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

  async getGuideDetailPack(input: Parameters<AiProvider["getGuideDetailPack"]>[0]) {
    const baseDetail = detailForItem(input.item, input.goal);
    const details = [
      applyDetailMode(baseDetail, input.item, input.goal, 1, "detail"),
      applyDetailMode(baseDetail, input.item, input.goal, 2, "more"),
      applyDetailMode(baseDetail, input.item, input.goal, 1, "answer")
    ];
    const skillNames = Array.from(new Set(details.flatMap((detail) => detail.techniques)));
    return {
      details,
      suggestedSkills: skillNames.map((name) => ({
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

  async getGuideDetailPacks(input: Parameters<AiProvider["getGuideDetailPacks"]>[0]) {
    const packs = input.items.map((item) => {
      const baseDetail = detailForItem(item, input.goal);
      return {
        itemId: item.id,
        details: [
          applyDetailMode(baseDetail, item, input.goal, 1, "detail"),
          applyDetailMode(baseDetail, item, input.goal, 2, "more"),
          applyDetailMode(baseDetail, item, input.goal, 1, "answer")
        ],
        suggestedSkills: baseDetail.techniques.map((name) => ({
          name,
          category: item.kind,
          definition: `Kỹ thuật liên quan tới ${item.title}.`,
          usage: "Dùng khi triển khai phần này trong project thật.",
          example: "Viết ví dụ nhỏ trước khi ghép vào project.",
          pitfalls: "Đừng viết quá nhiều logic một lần; kiểm tra sau từng bước.",
          practice: `Tạo một bài nhỏ chỉ luyện ${name}.`
        }))
      };
    });

    return {
      packs,
      suggestedSkills: mergeSkills(...packs.map((pack) => pack.suggestedSkills))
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

function applyDetailMode(
  detail: GuideDetail,
  item: GuideItem,
  goal: string,
  depth: number,
  mode: GuideDetailMode
): GuideDetail {
  const deeperHints = [
    "Viết comment mục tiêu trước, sau đó mới viết cú pháp thật.",
    "Tự kiểm tra phần dữ liệu vào, dữ liệu ra và điều kiện lỗi trước khi mở rộng.",
    "Sau mỗi đoạn code nhỏ, chạy thử hoặc tự trace bằng 1 ví dụ cụ thể.",
    "Nếu bí cú pháp, viết pseudo-code bằng tiếng Việt rồi đổi từng dòng sang code."
  ].slice(0, Math.max(2, Math.min(4, depth + 1)));

  const nextDetail: GuideDetail = {
    ...detail,
    mode,
    depth,
    deeperHints,
    tinyExample:
      mode === "more"
        ? `${detail.tinyExample}\n\n// Mở rộng ví dụ:\n// 1. Chuẩn bị dữ liệu mẫu nhỏ\n// 2. Gọi hàm/class vừa viết\n// 3. In kết quả để tự kiểm tra`
        : detail.tinyExample
  };

  if (mode === "answer") {
    nextDetail.completeCode = completeAnswerFor(item, goal);
    nextDetail.answerNotes = [
      "Đây là đáp án tham khảo hoàn chỉnh cho lúc bạn đã muốn xem lời giải.",
      "Hãy so sánh từng phần với comment skeleton để hiểu vì sao code được chia như vậy."
    ];
  }

  return nextDetail;
}

function completeAnswerFor(item: GuideItem, goal: string) {
  const text = `${goal} ${item.title}`.toLowerCase();
  if (text.includes("java") || text.includes("oop") || text.includes("student") || text.includes("sinh viên")) {
    return `import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class StudentApp {
    public static void main(String[] args) {
        StudentManager manager = new StudentManager();
        manager.addStudent(new Student("An", "S01", "Aa123456", 8.2));
        manager.addStudent(new Student("Binh", "S02", "Bb123456", 9.1));
        manager.addStudent(new Student("An", "S03", "Cc123456", 7.4));

        System.out.println("Password S01 hợp lệ: " + manager.getStudents().get(0).isPasswordValid());
        System.out.println("Sinh viên trùng tên: " + manager.findDuplicateNames());
        System.out.println("Điểm cao nhất: " + manager.findHighestAverage());
        System.out.println("Điểm thấp nhất: " + manager.findLowestAverage());
        System.out.println("Sắp xếp giảm dần: " + manager.sortByAverageDescending());
    }
}

class Student {
    private String name;
    private String studentId;
    private String password;
    private double averageScore;

    public Student(String name, String studentId, String password, double averageScore) {
        this.name = name;
        this.studentId = studentId;
        this.password = password;
        setAverageScore(averageScore);
    }

    public String getName() {
        return name;
    }

    public String getStudentId() {
        return studentId;
    }

    public double getAverageScore() {
        return averageScore;
    }

    public void setAverageScore(double averageScore) {
        if (averageScore < 0 || averageScore > 10) {
            throw new IllegalArgumentException("Điểm trung bình phải từ 0 đến 10");
        }
        this.averageScore = averageScore;
    }

    public boolean isPasswordValid() {
        return password != null
            && password.length() >= 8
            && password.matches(".*[A-Z].*")
            && password.matches(".*[a-z].*")
            && password.matches(".*\\\\d.*");
    }

    @Override
    public String toString() {
        return name + " (" + studentId + ") - " + averageScore;
    }
}

class StudentManager {
    private final List<Student> students = new ArrayList<>();

    public void addStudent(Student student) {
        students.add(student);
    }

    public List<Student> getStudents() {
        return students;
    }

    public List<String> findDuplicateNames() {
        List<String> duplicateNames = new ArrayList<>();
        for (int i = 0; i < students.size(); i++) {
            String name = students.get(i).getName();
            boolean seenBefore = false;
            boolean duplicated = false;
            for (int j = 0; j < students.size(); j++) {
                if (students.get(j).getName().equalsIgnoreCase(name)) {
                    if (j < i) seenBefore = true;
                    if (j != i) duplicated = true;
                }
            }
            if (duplicated && !seenBefore) {
                duplicateNames.add(name);
            }
        }
        return duplicateNames;
    }

    public Student findHighestAverage() {
        return students.stream().max(Comparator.comparingDouble(Student::getAverageScore)).orElse(null);
    }

    public Student findLowestAverage() {
        return students.stream().min(Comparator.comparingDouble(Student::getAverageScore)).orElse(null);
    }

    public List<Student> sortByAverageDescending() {
        return students.stream()
            .sorted(Comparator.comparingDouble(Student::getAverageScore).reversed())
            .toList();
    }
}`;
  }

  if (text.includes("calculator") || text.includes("máy tính")) {
    return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Calculator</title>
    <style>
      body { font-family: Arial, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0; }
      .calculator { width: 260px; display: grid; gap: 10px; }
      input { padding: 14px; font-size: 24px; text-align: right; }
      .keys { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
      button { padding: 14px; font-size: 18px; cursor: pointer; }
    </style>
  </head>
  <body>
    <main class="calculator">
      <input id="display" value="0" readonly />
      <section class="keys">
        <button data-key="7">7</button><button data-key="8">8</button><button data-key="9">9</button><button data-key="/">/</button>
        <button data-key="4">4</button><button data-key="5">5</button><button data-key="6">6</button><button data-key="*">*</button>
        <button data-key="1">1</button><button data-key="2">2</button><button data-key="3">3</button><button data-key="-">-</button>
        <button data-key="0">0</button><button data-key=".">.</button><button id="equals">=</button><button data-key="+">+</button>
        <button id="clear">C</button>
      </section>
    </main>
    <script>
      const display = document.querySelector("#display");
      let expression = "";

      document.querySelectorAll("[data-key]").forEach((button) => {
        button.addEventListener("click", () => {
          expression += button.dataset.key;
          display.value = expression;
        });
      });

      document.querySelector("#clear").addEventListener("click", () => {
        expression = "";
        display.value = "0";
      });

      document.querySelector("#equals").addEventListener("click", () => {
        try {
          display.value = String(Function('"use strict"; return (' + expression + ")")());
          expression = display.value;
        } catch {
          display.value = "Lỗi";
          expression = "";
        }
      });
    </script>
  </body>
</html>`;
  }

  return `// Đáp án tham khảo tối giản cho mục: ${item.title}
// 1. Viết dữ liệu mẫu nhỏ.
// 2. Viết hàm xử lý chính.
// 3. In kết quả để kiểm tra.

function main() {
  const input = ["bước 1", "bước 2", "bước 3"];
  const result = input.map((step, index) => \`\${index + 1}. \${step}\`);
  console.log(result.join("\\n"));
}

main();`;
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

function mergeSkills(...groups: SkillCardInput[][]) {
  const byName = new Map<string, SkillCardInput>();
  for (const skill of groups.flat()) {
    if (!byName.has(skill.name.toLowerCase())) byName.set(skill.name.toLowerCase(), skill);
  }
  return [...byName.values()];
}

function stackFromProjectContext(fileTree: string[]) {
  const joined = fileTree.join("\n").toLowerCase();
  const stack: string[] = [];
  if (joined.includes(".java")) stack.push("Java", "OOP");
  if (joined.includes("package.json")) stack.push("Node.js");
  if (joined.includes(".tsx") || joined.includes(".jsx")) stack.push("React");
  if (joined.includes(".ts") || joined.includes(".tsx")) stack.push("TypeScript");
  if (joined.includes(".py")) stack.push("Python");
  if (joined.includes(".html")) stack.push("HTML");
  if (joined.includes(".css")) stack.push("CSS");
  return stack;
}

function projectSkills(fileTree: string[], projectText: string): SkillCardInput[] {
  const text = `${fileTree.join("\n")}\n${projectText}`.toLowerCase();
  const skills: SkillCardInput[] = [];

  if (text.includes("react") || text.includes(".tsx") || text.includes(".jsx")) {
    skills.push({
      name: "React Component",
      category: "Frontend",
      definition: "Component là khối UI có state, props và hành vi riêng trong React.",
      usage: "Dùng để chia giao diện thành các phần nhỏ như panel, form, danh sách, toolbar.",
      example: "function GuidePanel({ items }) { return <section>{items.length}</section>; }",
      pitfalls: "Đừng để một component chứa quá nhiều state không liên quan; tách khi UI bắt đầu khó đọc.",
      practice: "Tách một form nhập liệu thành component riêng và truyền dữ liệu bằng props."
    });
  }

  if (text.includes("usestate") || text.includes("useeffect")) {
    skills.push({
      name: "React Hooks",
      category: "Frontend",
      definition: "Hooks giúp component React quản lý state, side effect và vòng đời logic.",
      usage: "Dùng useState cho dữ liệu UI, useEffect cho tác vụ phụ như load API hoặc debounce.",
      example: "const [query, setQuery] = useState(\"\");",
      pitfalls: "Thiếu dependency trong useEffect dễ gây dữ liệu cũ; thừa dependency dễ gọi API nhiều lần.",
      practice: "Viết ô tìm kiếm dùng useState và lọc danh sách theo query."
    });
  }

  if (text.includes("express") || text.includes("app.get") || text.includes("app.post")) {
    skills.push({
      name: "Express Route",
      category: "Backend",
      definition: "Route Express định nghĩa endpoint HTTP để frontend gọi vào backend.",
      usage: "Dùng cho API đọc/ghi dữ liệu, validate input, gọi provider AI hoặc thao tác file an toàn.",
      example: "app.post('/api/items', (req, res) => res.json({ ok: true }));",
      pitfalls: "Không tin dữ liệu từ client; luôn validate input và xử lý lỗi rõ ràng.",
      practice: "Tạo route GET trả danh sách mẫu và POST thêm một item mới."
    });
  }

  if (text.includes("z.object") || text.includes("zod")) {
    skills.push({
      name: "Zod Validation",
      category: "Backend",
      definition: "Zod dùng để kiểm tra và parse dữ liệu đầu vào theo schema TypeScript-friendly.",
      usage: "Dùng ở API endpoint để chặn dữ liệu thiếu trường, sai kiểu hoặc vượt giới hạn.",
      example: "const body = z.object({ title: z.string().min(1) }).parse(req.body);",
      pitfalls: "Đừng parse dữ liệu sau khi đã dùng nó; validate ngay đầu endpoint.",
      practice: "Viết schema cho form tạo task gồm title, priority và done."
    });
  }

  if (text.includes("sqlite") || text.includes("database")) {
    skills.push({
      name: "SQLite Local Storage",
      category: "Data",
      definition: "SQLite là database file local phù hợp cho app cá nhân không cần server cloud.",
      usage: "Dùng để lưu project, phiên hướng dẫn, kỹ thuật đã học và lịch sử phân tích.",
      example: "CREATE TABLE IF NOT EXISTS skills (id INTEGER PRIMARY KEY, name TEXT);",
      pitfalls: "Cần migration khi thêm cột mới để database cũ vẫn chạy được.",
      practice: "Tạo bảng notes và viết hàm thêm, sửa, xóa note."
    });
  }

  if (text.includes("class ") || text.includes(".java")) {
    skills.push(...javaSkills());
  }

  return skills;
}
