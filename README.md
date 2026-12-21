# StudyVault frontend

SPA React của StudyVault: không gian chứa quiz, bài học, PDF, trang HTML, link; phân quyền theo không gian; nhập nội dung bằng prompt mẫu dán vào AI.

Stack: React 19 + Vite + TypeScript + Tailwind 4 · TanStack Query · Supabase (client) · deploy Netlify.

Repo này là submodule `frontend/` của [StudyVault](https://github.com/daongochuy2516/StudyVault) (tài liệu thiết kế, luật dự án). Database, Edge Functions, Worker nằm ở [StudyVault-backend](https://github.com/daongochuy2516/StudyVault-backend).

## Chạy local

Cần Node 22 trở lên.

```bash
npm ci
cp .env.example .env.local   # điền VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev                  # http://localhost:5173
```

Chưa có `.env.local` thì app vẫn chạy, trang chủ hiện thông báo "Chưa nối Supabase".

## Lệnh

```bash
npm run build        # tsc -b && vite build
npm run lint         # oxlint
npm run format       # prettier --write (format:check trong CI)
npm test             # vitest
npm run test:e2e     # playwright trên bản build (vite preview :4173), cần Supabase local
npm run gen:types    # sinh src/lib/database.types.ts từ prod qua SSH (SUPABASE_SSH trong .env.local)
npm run check:secrets
```

Lần đầu chạy e2e cần `npx playwright install chromium`. E2e cần Supabase local dựng từ repo backend: clone StudyVault-backend vào `./backend`, `cd backend && npm ci && npx supabase start`, rồi build với URL và publishable key của bản local (CI làm đúng như vậy, xem `.github/workflows/ci.yml`).

Bộ mẫu chấm chung client/server `src/test/fixtures/grade-parity.json` và `short-text-answers.json` là bản sao từ `supabase/tests/013_srs.test.sql` của repo backend; CI backend so hai bản, sửa thì sửa cả hai.

## Deploy

Netlify đọc [`netlify.toml`](netlify.toml): build `npm run build`, publish `dist`, header bảo mật, redirect SPA, edge function OG. Đặt các biến `VITE_*` trong Netlify (xem `supabase/README.md` mục 5 ở repo backend). Push lên `main` là deploy production; mỗi PR có Deploy Preview, dùng chung Supabase với production.
