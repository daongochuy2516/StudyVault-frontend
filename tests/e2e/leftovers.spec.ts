/// <reference lib="dom" />
// evaluateAll chạy trong trình duyệt: cần kiểu DOM (tsconfig.node chỉ có lib ES).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { computeToc, readingMinutes } from '../../src/formats/svlf';
import { purgeItemsWhere } from './support/trash';

// Phase 6 batch B, WL (việc sót của batch A):
// - chú thích (footnote) nhảy được ở bài học, cả xem liền lẫn dạng trang A4 (id và neo cùng một
//   tiền tố `user-content-`, tờ 2 trở đi thêm `p<n>-`);
// - biên tập viên mở trình soạn quiz / bài học của không gian không sửa được → "Không tìm thấy",
//   không phải trình soạn hỏng khi lưu;
// - đáp án short_text chuẩn hoá ra rỗng (chỉ dấu kết hợp) bị chặn ngay ở trình soạn câu.
// Chạy trên Supabase local có seed (editor@studyvault.test, không gian công khai triet-hoc của admin,
// quiz trac-nghiem) và migration 011–013 (E2E_SUPABASE=1). Bài học tạo bằng REST, xoá ở cuối.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const API = (
  process.env.E2E_SUPABASE_URL ??
  process.env.VITE_SUPABASE_URL ??
  'http://localhost:54321'
).replace(/\/$/, '');
const KEY =
  process.env.E2E_SUPABASE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const PASSWORD = 'Matkhau123!';
const ADMIN = 'admin@studyvault.test';
const EDITOR = 'editor@studyvault.test';
/** Không gian công khai đã xuất bản của admin (seed): editor đọc được, không sửa được. */
const PUBLIC_SPACE = 'b0000000-0000-4000-8000-000000000001';
const PUBLIC_SLUG = 'triet-hoc';
/** Quiz trac-nghiem của seed trong triet-hoc. */
const SEED_QUIZ = 'c0000000-0000-4000-8000-000000000010';

/** Hai tờ, mỗi tờ một tham chiếu tới cùng chú thích [^1]. */
const BODY = [
  '## Mở đầu',
  '',
  'Tờ một có chú thích[^1].',
  '',
  '<!-- pagebreak -->',
  '',
  '## Phần hai',
  '',
  'Tờ hai dùng lại[^1].',
  '',
  '[^1]: Nội dung chú thích.',
].join('\n');

async function token(email: string): Promise<string> {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`token ${email}: ${res.status} ${await res.text()}`);
  const { access_token } = (await res.json()) as { access_token: string };
  return access_token;
}

async function rest(path: string, init: RequestInit, bearer: string): Promise<unknown> {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY,
      authorization: `Bearer ${bearer}`,
      'content-type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path}: ${res.status} ${text}`);
  return text ? (JSON.parse(text) as unknown) : null;
}

async function createLesson(slug: string): Promise<string> {
  const admin = await token(ADMIN);
  const rows = (await rest(
    'items',
    {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({
        space_id: PUBLIC_SPACE,
        type: 'lesson',
        slug,
        title: 'Bài có chú thích',
        status: 'published',
        sort_order: 9100,
      }),
    },
    admin,
  )) as { id: string }[];
  const id = rows[0]!.id;
  await rest(
    'rpc/save_lesson',
    {
      method: 'POST',
      body: JSON.stringify({
        p_item_id: id,
        p_lesson: {
          body_md: BODY,
          toc: computeToc(BODY),
          reading_minutes: readingMinutes(BODY),
          layout: 'paged',
        },
      }),
    },
    admin,
  );
  return id;
}

/** 022_lockdown: không xoá thẳng bảng items được nữa; tìm theo slug rồi trash_item → purge_item. */
async function deleteLesson(slug: string) {
  const target = { api: API, key: KEY, bearer: await token(ADMIN) };
  await purgeItemsWhere(target, `slug=eq.${slug}&space_id=eq.${PUBLIC_SPACE}`);
}

async function login(page: Page, email: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(next.replace(/[/?]/g, '\\$&')));
}

/** Neo trỏ tới một id có thật trong trang, và bấm vào thì phần tử đích nằm trong khung nhìn. */
async function expectJump(page: Page, link: Locator) {
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^#user-content-/);
  const target = page.locator(`[id="${href!.slice(1)}"]`);
  await expect(target).toHaveCount(1);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href!.replace(/[-]/g, '\\$&')}$`));
  await expect(target).toBeInViewport();
}

test.describe('chú thích nhảy được trong bài học', () => {
  let slug = '';

  test.beforeAll(async () => {
    const rand = Math.random().toString(36).slice(2, 7);
    slug = `chu-thich-${test.info().project.name}-${Date.now().toString(36)}-${rand}`;
    await createLesson(slug);
  });

  test.afterAll(async () => {
    if (slug) await deleteLesson(slug);
  });

  test('xem liền: tham chiếu → chú thích → ↩ về tham chiếu', async ({ page }) => {
    await page.goto(`/s/${PUBLIC_SLUG}/${slug}?layout=flow`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bài có chú thích');
    const refs = page.locator('a[data-footnote-ref]');
    await expect(refs).toHaveCount(2);
    await expect(refs.first()).toHaveAttribute('href', '#user-content-fn-1');
    await expectJump(page, refs.first());
    await expectJump(page, page.locator('a[data-footnote-backref]').first());
    await expect(page.locator('[id^="user-content-user-content-"]')).toHaveCount(0);
  });

  test('dạng trang A4: chú thích của tờ 2 có id riêng, nhảy được cả hai chiều', async ({
    page,
  }) => {
    await page.goto(`/s/${PUBLIC_SLUG}/${slug}`);
    await expect(page.locator('[data-sheet]')).toHaveCount(2);
    const sheet2 = page.locator('[data-sheet="2"]');
    const ref = sheet2.locator('a[data-footnote-ref]');
    await expect(ref).toHaveAttribute('href', '#user-content-p2-fn-1');
    await expectJump(page, ref);
    await expectJump(page, sheet2.locator('a[data-footnote-backref]').first());
    const ids = await page.locator('[id]').evaluateAll((els) => els.map((el) => el.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

test.describe('biên tập viên: trình soạn của không gian không sửa được', () => {
  let slug = '';
  let lessonId = '';

  test.beforeAll(async () => {
    const rand = Math.random().toString(36).slice(2, 7);
    slug = `quyen-sua-${test.info().project.name}-${Date.now().toString(36)}-${rand}`;
    lessonId = await createLesson(slug);
  });

  test.afterAll(async () => {
    if (slug) await deleteLesson(slug);
  });

  test('quiz và bài học của admin: "Không tìm thấy", không có trình soạn', async ({ page }) => {
    await login(page, EDITOR, '/admin/spaces');
    await page.goto(`/admin/spaces/${PUBLIC_SPACE}/quiz/${SEED_QUIZ}`);
    await expect(page.getByText('Không tìm thấy quiz')).toBeVisible();
    await expect(page.getByRole('tablist')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Thêm câu' })).toHaveCount(0);

    await page.goto(`/admin/spaces/${PUBLIC_SPACE}/lesson/${lessonId}`);
    await expect(page.getByText('Không tìm thấy bài học')).toBeVisible();
    await expect(page.locator('textarea')).toHaveCount(0);
  });
});

test.describe('trình soạn câu: short_text chuẩn hoá ra rỗng', () => {
  test('đáp án chỉ có dấu kết hợp bị chặn trước khi gửi', async ({ page }) => {
    await login(page, ADMIN, '/admin');
    await page.goto(`/admin/spaces/${PUBLIC_SPACE}/quiz/${SEED_QUIZ}`);
    await page.getByRole('button', { name: 'Thêm câu' }).first().click();
    // Màn rộng: trình soạn là khung bên cạnh; màn hẹp: hộp thoại. Lấy theo form chứa ô "Loại câu".
    const form = page.locator('form').filter({
      has: page.getByRole('combobox', { name: 'Loại câu' }),
    });
    await form.getByLabel(/Đề bài/).fill('Câu thử đáp án rỗng (không lưu)');
    await form.getByRole('combobox', { name: 'Loại câu' }).click();
    await page.getByRole('option', { name: 'Điền ngắn' }).click();
    await form.getByLabel('Đáp án chấp nhận 1').fill('\u0301\u0323');
    let saved = false;
    page.on('request', (req) => {
      if (req.url().includes('/rpc/save_question')) saved = true;
    });
    // Nút gửi của trình soạn là nút "Thêm câu" cuối cùng (nút đầu là của danh sách).
    await page.getByRole('button', { name: 'Thêm câu' }).last().click();
    await expect(
      page.getByText('Đáp án chỉ có dấu hoặc khoảng trắng đặc biệt, bỏ đi thì rỗng', {
        exact: false,
      }),
    ).toBeVisible();
    await expect(form.getByLabel('Đáp án chấp nhận 1')).toHaveAttribute('aria-invalid', 'true');
    expect(saved).toBe(false);
  });
});
