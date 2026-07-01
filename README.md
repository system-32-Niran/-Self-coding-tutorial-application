# Self Code Guide

Ứng dụng web local giúp người dùng tự học code theo kiểu từng tầng: outline tổng quát trước, mở chi tiết khi cần, kiểm tra code, lưu kỹ thuật đã biết/chưa biết và chèn comment hướng dẫn vào file sau khi xác nhận.

## Chạy app

```bash
pnpm install
pnpm dev
```
Bạn không cần chạy pnpm install nữa nếu đang dùng đúng project này. Hãy chạy app bằng lệnh này trong PowerShell:

powershell -ExecutionPolicy Bypass -File .\scripts\run-dev.ps1

(cách tắt app chạy ngầm: powershell -ExecutionPolicy Bypass -File .\scripts\stop-dev.ps1)

Sau đó mở:

http://127.0.0.1:5173

Nếu vẫn lỗi, dùng cách đầy đủ hơn:

$env:PATH="C:\Users\Ninh\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin;$env:PATH"
$env:TEMP="$PWD\.tmp"
$env:TMP="$PWD\.tmp"
& "C:\Users\Ninh\.cache\codex-runtimes\codex-primary-runtime\dependencies\bin\pnpm.cmd" dev

Muốn sau này gõ được pnpm bình thường thì bạn cần cài Node.js và pnpm global:

winget install OpenJS.NodeJS.LTS
corepack enable
corepack prepare pnpm@latest --activate



Frontend chạy ở `http://127.0.0.1:5173`, backend chạy ở `http://127.0.0.1:8787`.

Nếu dùng OpenAI thật, tạo file `.env` từ `.env.example` và điền `OPENAI_API_KEY`. Nếu không có key, app vẫn chạy bằng `mock` provider.

## Tính năng v1

- Mở folder project thật bằng đường dẫn local: nhập path rồi bấm Enter hoặc nút `Enter path`.
- Nút folder mở dialog chọn folder của browser. Do giới hạn bảo mật của browser, dialog này không trả đường dẫn tuyệt đối; muốn backend đọc/sửa file local thì vẫn cần nhập hoặc paste path.
- Project Explorer hiển thị dạng cây thư mục giống VS Code, có mở/đóng folder con, tạo file, tạo folder, đổi tên và xóa entry trong project đang mở.
- Đọc cây file, mở file, chỉnh code trong Monaco Editor và lưu file.
- Tạo hướng dẫn tổng quát cho web/app/game/bài tập.
- Khi tạo hướng dẫn, backend gửi thêm cây file và mẫu code trong project cho AI để AI phát hiện kỹ thuật/framework/cấu trúc liên quan và thêm vào hồ sơ kỹ thuật.
- Manual Bridge: tạo prompt chuẩn để dùng với Codex, Claude, Antigravity, ChatGPT hoặc Gemini web mà không cần nhập API key vào app; dán JSON trả về để app lưu guide/session/skills như bình thường.
- Lưu lịch sử phiên hướng dẫn trong SQLite để mở lại khi đang làm dở; có thể đổi tên hoặc xóa phiên.
- Lưu cả nội dung chi tiết đã mở theo từng mục/mức (`detail`, `more`, `answer`) để đổi phiên hoặc mở lại không phải gọi AI lại.
- Guide Panel hiển thị lịch sử phiên dạng dropdown: bấm một phiên để mở các mục hướng dẫn bên trong.
- Bấm từng mục để mở hướng dẫn chi tiết: mục đích, cách làm, kỹ thuật, lỗi thường gặp, ví dụ nhỏ, bài luyện.
- Có nút gợi ý sâu hơn theo nhiều cấp và nút đáp án để xem code hoàn chỉnh khi người dùng chủ động yêu cầu.
- Phân tích code bằng rule local và có thể kiểm tra sâu bằng AI provider.
- Lưu kỹ thuật người dùng đã biết, đang học hoặc chưa biết trong SQLite; có tìm kiếm, bộ lọc mặc định `Chưa biết`, và màn hình chi tiết kỹ thuật.
- Có profile drawer để xem thống kê kỹ thuật và ôn lại các kỹ thuật đã học.
- Có nút đóng/mở các panel Project, Guide, Editor, Learning và Chi tiết để giảm rối màn hình.
- Preview comment hướng dẫn trước khi chèn vào file.

## Nguyên tắc AI

AI phải ưu tiên dạy người dùng tự code. Với bài Java/OOP, hướng dẫn bắt đầu bằng comment như `Khai báo lớp`, `Khai báo thuộc tính`, `Hàm khởi tạo Constructor`, `Getter`, `Setter`, không viết thẳng đáp án hoàn chỉnh ở tầng tổng quát.
