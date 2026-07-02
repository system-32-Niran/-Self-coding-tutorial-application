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

----------------------------------------------------------------------------------------------------------------------------------------------------------

## v0.2.0

### Added
- Add project context scanning when creating guides so AI can detect techniques, frameworks, and structure from opened project files.
- Exclude sensitive/heavy files from project context, including .env, .env.local, lockfiles, node_modules, dist, data, and .git.
- Add guide session management: rename sessions, delete sessions, and display sessions as dropdown menus with guide items inside.
- Persist detailed guide content by session, item, mode, and depth so switching sessions does not require regenerating AI output.
- Restore saved detail cache when reopening sessions to avoid wasting tokens.
- Add Manual Bridge for Codex, Claude, Antigravity, ChatGPT, and Gemini Web without API keys.
- Manual Bridge can generate a copyable prompt from project context, then import JSON output back into the app.
- Imported bridge results are saved as normal guide sessions and suggested skills.
- Improve skill detail UX so clicking a skill opens the detail panel and explains how skill status works.
- Update mock provider to infer more skills from project context such as React, Hooks, Express, Zod, SQLite, and Java/OOP.
- Add backend tests for project context safety, guide detail cache, and external bridge parsing.
- Update README for project context, session management, detail caching, and Manual Bridge.

----------------------------------------------------------------------------------------------------------------------------------------------------------

## v0.3.0

### Added
- Add guide detail strategy: outline-only/từng phần or generate all details at guide creation.
- Add batch detail generation for OpenAI, Claude, Gemini, and mock providers.
- Cache full detail packs in SQLite, including detail, more, and answer modes.
- Update Manual Bridge prompt/import to support importing full outline plus all item details in one JSON.
- Add fallback behavior when full-detail generation exceeds token/output limits.
- Improve Guide UI with detail strategy selector, cached detail tabs, compact Manual Bridge, and scrollable session outlines.
- Add tests for full detail pack generation and Manual Bridge detail import.

----------------------------------------------------------------------------------------------------------------------------------------------------------

## v0.3.5: Fix Manual Bridge import for code strings

### Added
- Repair unescaped quotes inside completeCode when importing Manual Bridge JSON.
- Clarify Manual Bridge prompt to require JSON-safe code strings.
- Add regression test for Python code containing quoted strings.

----------------------------------------------------------------------------------------------------------------------------------------------------------

## v0.4.0: Improve guide detail viewing and answer overview

### Added
- Add expanded detail panel mode for easier reading.
- Add copy actions for comments, code, sections, and preview comments.
- Add full answer overview that combines cached answer details with guide comments.
- Repair unescaped quotes in Manual Bridge completeCode imports.

----------------------------------------------------------------------------------------------------------------------------------------------------------

## v0.4.1: Make guide detail header scroll with content

### Added
- Make guide detail header scroll with content for easier reading.


