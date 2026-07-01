# Version History

File này dùng để lưu những thay đổi quan trọng qua từng phiên bản của project.

## v0.1.0 - 2026-07-01

### Added
- Tạo app local Self Code Guide bằng React, TypeScript, Node, Express và SQLite.
- Thêm Monaco Editor để người dùng tự mở, đọc, sửa và lưu file trong project local.
- Thêm Project Explorer dạng cây thư mục, có mở/đóng folder con, tạo file/folder, đổi tên và xóa entry trong project đang mở.
- Thêm luồng tạo hướng dẫn học code theo nhiều tầng: outline tổng quát, gợi ý chi tiết, gợi ý sâu hơn và đáp án khi người dùng chủ động yêu cầu.
- Thêm provider mock, OpenAI, Claude và Gemini qua backend, API key đọc từ `.env`.
- Thêm lưu lịch sử guide session trong SQLite để mở lại tiến độ đang làm dở.
- Thêm hồ sơ kỹ thuật: đã biết, đang học, chưa biết; có tìm kiếm, bộ lọc và màn hình chi tiết kỹ thuật.
- Thêm review/analyze code bằng rule local và tùy chọn kiểm tra sâu bằng AI.
- Thêm preview comment hướng dẫn trước khi ghi vào file thật.
- Thêm profile drawer để xem thống kê kỹ thuật và ôn lại kỹ thuật đã học.
- Thêm script chạy/dừng dev server local và README hướng dẫn chạy app.

### Verified
- Frontend typecheck pass.
- Backend typecheck pass.
- Backend tests pass.
- Frontend build pass.
- Backend build pass.
