# StudyVault

Web học tập cá nhân: tạo quiz, bài học, đăng PDF / trang HTML, phân quyền theo từng bộ tài liệu (công khai · mật khẩu · tài khoản · riêng tư), và **nhập nội dung bằng AI** qua prompt mẫu dán vào Claude.

Stack: React 19 + Vite + TypeScript + Tailwind 4 · TanStack Query · Supabase (Postgres + RLS, Auth, Storage, Edge Functions) · deploy Netlify.

> **Trạng thái:** Phase 0 (khởi tạo). Thiết kế nằm trong [`docs/`](docs/README.md).

## Chạy local

Cần Node 22 trở lên.

```bash
npm ci
cp .env.example .env.local   # điền VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev                  # http://localhost:5173
```

Chưa có `.env.local` thì app vẫn chạy, trang chủ hiện thông báo "Chưa nối Supabase".

Kiểm tra trước khi gửi PR:

```bash
npm run lint && npm run build && npm test && npm run test:e2e
```

Lần đầu chạy e2e cần `npx playwright install chromium`. Test database (pgTAP) chạy trong CI; muốn chạy tại máy thì cần Docker: `npx supabase db start` rồi `npm run test:db`.

## Cài database

Làm theo [`supabase/README.md`](supabase/README.md): dựng Supabase self-host, chạy các file `supabase/migrations/NNN_*.sql` bằng `npm run db -- migrate`, cấu hình Auth.

## Deploy

Netlify đọc [`netlify.toml`](netlify.toml): build `npm run build`, publish `dist`, header bảo mật, redirect SPA. Đặt ba biến `VITE_*` trong Netlify (xem `supabase/README.md` mục 5). Push lên `main` là deploy production; mỗi PR có Deploy Preview, dùng chung project Supabase với production.

## Tài liệu

- [Baseline](docs/project/baseline/00-index.md): sản phẩm, phân quyền, kiến trúc, dữ liệu, định dạng nội dung, trợ lý AI, giao diện, bảo mật, quy ước.
- [Kế hoạch](docs/project/plan/00-roadmap.md): roadmap, Phase 0 → 7, test, triển khai, chuyển nội dung cũ, rủi ro, backlog.
