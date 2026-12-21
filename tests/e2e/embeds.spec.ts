import { expect, test, type Page } from '@playwright/test';
import { computeToc, readingMinutes } from '../../src/formats/svlf';
import { purgeItemsWhere } from './support/trash';

// P6-16 (W10): câu hỏi nhúng trong bài học (khối :::quiz, SVLF v2). Câu inline chấm ngay trên máy,
// giải thích hiện sau khi trả lời, "Làm lại"; câu tham chiếu quiz `trac-nghiem` của seed tải bằng
// get_embedded_questions (020_embeds); câu không tìm thấy ẩn với khách, admin thấy khung lỗi; không
// có lượt làm nào được ghi (không gọi submit_attempt). Chạy trên Supabase local có seed và migration
// 020 (E2E_SUPABASE=1). Bài học tạo bằng REST với quyền admin rồi xoá ở cuối.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const API = (
  process.env.E2E_SUPABASE_URL ??
  process.env.VITE_SUPABASE_URL ??
  'http://localhost:54321'
).replace(/\/$/, '');
const PUBLISHABLE_KEY =
  process.env.E2E_SUPABASE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const PASSWORD = 'Matkhau123!';
const ADMIN = 'admin@studyvault.test';
/** Không gian công khai đã xuất bản (seed), có quiz `trac-nghiem` (phần p1: câu 1–3). */
const PUBLIC_SPACE = 'b0000000-0000-4000-8000-000000000001';
const PUBLIC_SLUG = 'triet-hoc';

const INLINE_STEM = 'Thủ đô của Việt Nam là thành phố nào?';
const INLINE_EXPLANATION = 'Thăng Long được chọn làm kinh đô năm 1010.';
/** Đề câu 1 phần p1 của quiz seed. */
const REF_STEM = 'Hình thức tồn tại của vật chất là gì?';

function lessonBody() {
  return [
    '## Kiến thức',
    '',
    'Đoạn mở đầu của bài học.',
    '',
    ':::quiz',
    JSON.stringify(
      {
        stem: INLINE_STEM,
        options: ['Huế', 'Hà Nội', 'Đà Nẵng'],
        answer: 'B',
        explanation: INLINE_EXPLANATION,
      },
      null,
      2,
    ),
    ':::',
    '',
    '## Ôn lại',
    '',
    ':::quiz item="trac-nghiem" ref="p1/1, p1/99"',
    '',
    'Hết bài.',
  ].join('\n');
}

async function token(email: string): Promise<string> {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const { access_token } = (await res.json()) as { access_token: string };
  return access_token;
}

async function rest(path: string, init: RequestInit, bearer: string) {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: PUBLISHABLE_KEY,
      authorization: `Bearer ${bearer}`,
      'content-type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path}: ${res.status} ${text}`);
  return text ? (JSON.parse(text) as unknown) : null;
}

async function createLesson(slug: string, title: string) {
  const admin = await token(ADMIN);
  // Không gửi id: server sinh (015), đọc lại qua return=representation.
  const rows = (await rest(
    'items',
    {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({
        space_id: PUBLIC_SPACE,
        type: 'lesson',
        slug,
        title,
        status: 'published',
        sort_order: 9200,
      }),
    },
    admin,
  )) as { id: string }[];
  const id = rows[0]!.id;
  const body = lessonBody();
  await rest(
    'rpc/save_lesson',
    {
      method: 'POST',
      body: JSON.stringify({
        p_item_id: id,
        p_lesson: { body_md: body, toc: computeToc(body), reading_minutes: readingMinutes(body) },
      }),
    },
    admin,
  );
  return id;
}

/** 022_lockdown: không xoá thẳng bảng items được nữa; tìm theo slug rồi trash_item → purge_item. */
async function deleteLesson(slug: string) {
  const target = { api: API, key: PUBLISHABLE_KEY, bearer: await token(ADMIN) };
  await purgeItemsWhere(target, `slug=eq.${slug}&space_id=eq.${PUBLIC_SPACE}`);
}

async function login(page: Page, email: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(next.replace(/[/?]/g, '\\$&')));
}

/** Ghi lại mọi lần gọi submit_attempt (câu nhúng không được ghi lượt làm). */
function watchAttempts(page: Page): string[] {
  const calls: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/rpc/submit_attempt')) calls.push(req.url());
  });
  return calls;
}

test.describe('bài học: câu hỏi nhúng :::quiz', () => {
  let slug = '';
  let url = '';
  let title = '';

  // fullyParallel: mỗi worker một bài riêng (slug ngẫu nhiên).
  test.beforeAll(async () => {
    const rand = Math.random().toString(36).slice(2, 7);
    slug = `cau-hoi-nhung-${test.info().project.name}-${Date.now().toString(36)}-${rand}`;
    title = `Bài có câu hỏi ${rand}`;
    url = `/s/${PUBLIC_SLUG}/${slug}`;
    await createLesson(slug, title);
  });

  test.afterAll(async () => {
    if (slug) await deleteLesson(slug);
  });

  test('khách: trả lời câu inline và câu tham chiếu, Làm lại; câu thiếu bị ẩn', async ({
    page,
  }) => {
    const attempts = watchAttempts(page);
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);

    const inline = page.locator('[data-quiz-embed="question"]', { hasText: INLINE_STEM });
    await expect(inline).toBeVisible();
    await expect(page.getByText(INLINE_EXPLANATION)).toHaveCount(0);
    await inline.getByRole('radio', { name: /Huế/ }).click();
    await expect(inline.getByText('Chưa đúng.', { exact: true }).first()).toBeVisible();
    await expect(inline.getByText(INLINE_EXPLANATION)).toBeVisible();
    await inline.getByRole('button', { name: 'Làm lại' }).click();
    await expect(inline.getByText(INLINE_EXPLANATION)).toHaveCount(0);
    await inline.getByRole('radio', { name: /Hà Nội/ }).click();
    await expect(inline.getByText('Chính xác!', { exact: true }).first()).toBeVisible();

    const ref = page.locator('[data-quiz-embed="question"]', { hasText: REF_STEM });
    await expect(ref).toBeVisible();
    await expect(ref.getByText(/Câu 1 · Phần 1/)).toBeVisible();
    await ref.getByRole('radio', { name: /Không gian, thời gian/ }).click();
    await expect(ref.getByText('Chính xác!', { exact: true }).first()).toBeVisible();

    // p1/99 không có: khách không thấy gì (kể cả khung lỗi).
    await expect(page.locator('[data-quiz-embed="error"]')).toHaveCount(0);
    // Mục lục vẫn nhảy đúng tới heading sau khối câu hỏi.
    await expect(page.locator('#h-on-lai')).toHaveCount(1);
    expect(attempts).toEqual([]);
  });

  test('admin: câu không tìm thấy hiện khung lỗi để sửa', async ({ page }) => {
    await login(page, ADMIN, url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    const problem = page.locator('[data-quiz-embed="error"]');
    await expect(problem).toBeVisible();
    await expect(problem).toContainText('p1/99');
    await expect(problem).toContainText('trac-nghiem');
  });
});
