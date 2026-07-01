# Self Code Guide

Web app local giup ban tu hoc code theo tung tang: tao outline tong quat truoc, mo chi tiet khi can, kiem tra code, luu ky thuat da biet/chua biet, va chen comment huong dan vao file sau khi ban xac nhan.

## Chay app

Neu may chua co `pnpm` global, dung script co san:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\run-dev.ps1
```

Neu da co Node.js va pnpm global:

```bash
pnpm install
pnpm dev
```

Frontend chay o `http://127.0.0.1:5173`, backend chay o `http://127.0.0.1:8787`.

## AI providers

App ho tro cac provider:

- `mock`: chay khong can API key.
- `openai`: set `OPENAI_API_KEY` va tuy chon `OPENAI_MODEL`.
- `claude`: set `CLAUDE_API_KEY` va tuy chon `CLAUDE_MODEL`.
- `gemini`: set `GEMINI_API_KEY` va tuy chon `GEMINI_MODEL`.

API key chi nam o backend local trong file `.env`, khong gui len React frontend.

## Tinh nang v1

- Mo folder project that bang duong dan local.
- Doc cay file, mo file, sua code trong Monaco Editor va luu file.
- Tao huong dan tong quat cho web/app/game/bai tap.
- Bam tung muc de mo huong dan chi tiet: muc dich, cach lam, ky thuat, loi thuong gap, vi du nho, bai luyen.
- Phan tich code bang rule local va co the kiem tra sau bang provider AI.
- Luu ky thuat nguoi dung da biet, dang hoc hoac chua biet trong SQLite.
- Preview comment huong dan truoc khi chen vao file.

## Nguyen tac AI

AI phai uu tien day ban tu code. Voi bai Java/OOP, huong dan bat dau bang comment nhu `Khai bao lop`, `Khai bao thuoc tinh`, `Ham khoi tao Constructor`, `Getter`, `Setter`, khong viet thang dap an hoan chinh o tang tong quat.
