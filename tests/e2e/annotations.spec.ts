/// <reference lib="dom" />
// page.evaluate chạy trong trình duyệt: cần kiểu DOM (tsconfig.node chỉ có lib ES).
import { expect, test, type Page } from '@playwright/test';
import { computeToc, readingMinutes } from '../../src/formats/svlf';
import { purgeItemsWhere } from './support/trash';

// P6-14 (W9): tô sáng / ghi chú trên bài học còn sau khi tải lại (khách: localStorage; tài khoản:
// bảng annotations của 014_annotations), và hiện ở /me. Chạy trên Supabase local có seed và
// migration 014 (E2E_SUPABASE=1). Bài học tạo bằng REST với quyền admin rồi xoá ở cuối (xoá mục là
// xoá luôn annotations, on delete cascade).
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
const MEMBER = 'member@studyvault.test';
/** Không gian công khai đã xuất bản (seed). */
const PUBLIC_SPACE = 'b0000000-0000-4000-8000-000000000001';
const PUBLIC_SLUG = 'triet-hoc';

const KEY_SENTENCE = 'năng lượng không tự sinh ra và không tự mất đi';
const OTHER_SENTENCE = 'vật chất tồn tại khách quan';

function lessonBody() {
  return [
    '## Khái niệm',
    '',
    `Định luật bảo toàn: ${KEY_SENTENCE}, nó chỉ chuyển từ dạng này sang dạng khác.`,
    '',
    '## Ví dụ',
    '',
    `Quan điểm duy vật cho rằng ${OTHER_SENTENCE}, không phụ thuộc vào ý thức con người.`,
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
        sort_order: 9100,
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

/** Chọn một cụm chữ trong bài (như kéo chuột); trình đọc mở ô tô sáng sau sự kiện selectionchange. */
async function selectPhrase(page: Page, phrase: string) {
  // Tiêu đề (h1) hiện trước thân bài (Markdown nạp lười): đợi đoạn chữ có trong thân bài đã.
  await page.waitForFunction(
    (needle) =>
      document.querySelector('[data-lesson-body]')?.textContent?.includes(needle) ?? false,
    phrase,
  );
  await page.evaluate((needle) => {
    const body = document.querySelector('[data-lesson-body]');
    if (!body) throw new Error('no lesson body');
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent?.indexOf(needle) ?? -1;
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + needle.length);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    throw new Error(`phrase not found: ${needle}`);
  }, phrase);
}

/** Số đoạn đang được vẽ tô sáng: CSS Custom Highlight API (Chromium) hoặc lớp phủ dự phòng. */
async function paintedCount(page: Page) {
  return page.evaluate(() => {
    const registry = (globalThis as { CSS?: { highlights?: Map<string, { size: number }> } }).CSS
      ?.highlights;
    if (registry) {
      let n = 0;
      for (const [name, h] of registry) {
        if (/^sv-annot-(yellow|green|blue|pink|purple)$/.test(name)) n += h.size;
      }
      return n;
    }
    return new Set(
      Array.from(
        document.querySelectorAll('[data-lesson-body] [data-annot-overlay] [data-annot]'),
      ).map((m) => m.getAttribute('data-annot')),
    ).size;
  });
}

/** Mở bảng Ghi chú: nút trên thanh công cụ (≥ 640px) hoặc nút nổi (màn hẹp). */
async function openPanel(page: Page) {
  const toolbar = page.locator('[data-annot-panel-open]');
  if (await toolbar.isVisible()) await toolbar.click();
  else await page.locator('[data-annot-fab]').click();
  return page.locator('[data-annot-panel]');
}

test.describe('trình đọc: tô sáng và ghi chú', () => {
  let slug = '';
  let url = '';
  let title = '';

  // fullyParallel: mỗi worker chạy beforeAll riêng, nên mỗi worker một bài riêng (slug ngẫu nhiên).
  test.beforeAll(async () => {
    const rand = Math.random().toString(36).slice(2, 7);
    slug = `ghi-chu-${test.info().project.name}-${Date.now().toString(36)}-${rand}`;
    title = `Bài ghi chú ${rand}`;
    url = `/s/${PUBLIC_SLUG}/${slug}`;
    await createLesson(slug, title);
  });

  test.afterAll(async () => {
    if (slug) await deleteLesson(slug);
  });

  test('khách: tô sáng còn sau khi tải lại (lưu trên máy)', async ({ page }) => {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await selectPhrase(page, KEY_SENTENCE);
    const popover = page.getByRole('dialog', { name: 'Tô sáng đoạn đã chọn' });
    await expect(popover).toBeVisible();
    await popover.getByRole('button', { name: 'Tô màu Vàng' }).click();
    await expect(popover).toBeHidden();
    await expect.poll(() => paintedCount(page)).toBe(1);

    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect.poll(() => paintedCount(page)).toBe(1);
    const panel = await openPanel(page);
    await expect(panel.locator('[data-annot-list] li')).toHaveCount(1);
    await expect(panel.getByText(KEY_SENTENCE)).toBeVisible();
    await expect(panel.getByText(/chỉ lưu trên trình duyệt này/)).toBeVisible();
  });

  test('tài khoản: tô sáng kèm ghi chú lưu trên server, còn sau khi tải lại, hiện ở /me', async ({
    page,
  }) => {
    // Ghi chú riêng cho mỗi bài: mobile và desktop chạy song song cùng tài khoản, /me liệt kê cả hai.
    const note = `Nhớ phân biệt với duy tâm #${slug.slice(-5)}`;
    await login(page, MEMBER, url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await selectPhrase(page, OTHER_SENTENCE);
    const popover = page.getByRole('dialog', { name: 'Tô sáng đoạn đã chọn' });
    await popover.getByRole('button', { name: 'Thêm ghi chú' }).click();
    await popover.getByRole('textbox', { name: 'Ghi chú' }).fill(note);
    // Tô ngay trên màn hình (lạc quan) trước khi server lưu xong: đợi lệnh ghi về rồi mới tải lại,
    // không thì tải lại cắt ngang request và tô sáng mất.
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'POST' && /\/rest\/v1\/annotations\b/.test(r.url()),
    );
    await popover.getByRole('button', { name: 'Lưu ghi chú' }).click();
    expect((await saved).ok()).toBe(true);
    await expect(popover).toBeHidden();
    await expect.poll(() => paintedCount(page)).toBe(1);

    await page.reload();
    await expect.poll(() => paintedCount(page)).toBe(1);
    const panel = await openPanel(page);
    await expect(panel.locator('[data-annot-list] li')).toHaveCount(1);
    await expect(panel.getByText(note)).toBeVisible();
    await expect(panel.getByText(/chỉ bạn xem được/)).toBeVisible();

    await page.goto('/me');
    const notes = page.getByRole('region', { name: 'Ghi chú của tôi' });
    await expect(notes.getByText(title)).toBeVisible();
    await expect(notes.getByText(note)).toBeVisible();
  });
});
