/// <reference lib="dom" />
// page.evaluate chạy trong trình duyệt: cần kiểu DOM (tsconfig.node chỉ có lib ES).
import { expect, test, type Page } from '@playwright/test';
import { computeToc, readingMinutes } from '../../src/formats/svlf';
import { purgeItemsWhere } from './support/trash';

// P6-13 / P6-17 (W8): chế độ trang A4 (tờ, hai trang cạnh nhau, giả lập in), dấu trang còn sau khi
// tải lại (khách: localStorage; tài khoản: bảng annotations của 014_annotations). Chạy trên
// Supabase local có seed và migration 014 (E2E_SUPABASE=1). Bài học được tạo bằng REST với quyền
// admin rồi xoá ở cuối (xoá mục là xoá luôn annotations, on delete cascade).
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

/** Ba tờ; heading "Ví dụ" lặp ở tờ 1 và tờ 3 (id phải theo cả bài: vi-du, vi-du-1). */
function pagedBody() {
  const filler = (n: number) =>
    Array.from(
      { length: n },
      (_, i) =>
        `Đoạn ${i + 1}: nội dung đủ dài để chiếm vài dòng trên tờ A4, mô tả khái niệm và ví dụ minh hoạ cho người học.`,
    ).join('\n\n');
  return [
    '## Mở đầu',
    '',
    filler(3),
    '',
    '### Ví dụ',
    '',
    'Ví dụ thứ nhất.',
    '',
    '<!-- pagebreak -->',
    '',
    '## Phần hai',
    '',
    filler(4),
    '',
    '<!-- pagebreak -->',
    '',
    '## Phần ba',
    '',
    '### Ví dụ',
    '',
    'Ví dụ thứ hai.',
    '',
    filler(2),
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

/** Tạo bài học đã xuất bản, bố cục 'paged', trong không gian công khai. */
async function createPagedLesson(slug: string) {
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
        title: 'Bài trang A4',
        status: 'published',
        sort_order: 9000,
      }),
    },
    admin,
  )) as { id: string }[];
  const id = rows[0]!.id;
  const body = pagedBody();
  await rest(
    'rpc/save_lesson',
    {
      method: 'POST',
      body: JSON.stringify({
        p_item_id: id,
        p_lesson: {
          body_md: body,
          toc: computeToc(body),
          reading_minutes: readingMinutes(body),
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

const isMobile = () => test.info().project.name === 'mobile';

test.describe('trình đọc: trang A4, in, dấu trang', () => {
  let slug = '';
  let url = '';

  // fullyParallel: mỗi worker chạy beforeAll riêng, nên mỗi worker một bài riêng (slug ngẫu nhiên).
  test.beforeAll(async () => {
    const rand = Math.random().toString(36).slice(2, 7);
    slug = `trang-a4-${test.info().project.name}-${Date.now().toString(36)}-${rand}`;
    url = `/s/${PUBLIC_SLUG}/${slug}`;
    await createPagedLesson(slug);
  });

  test.afterAll(async () => {
    if (slug) await deleteLesson(slug);
  });

  test('bố cục paged: mở sẵn dạng tờ A4, id heading theo cả bài, không tràn ngang', async ({
    page,
  }) => {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bài trang A4');
    await expect(page.getByText('Đang xem dạng trang A4')).toBeVisible();
    const sheets = page.locator('[data-sheet]');
    await expect(sheets).toHaveCount(3);
    await expect(page.getByRole('region', { name: 'Trang 3 / 3' })).toContainText('Ví dụ thứ hai.');

    // "Ví dụ" ở tờ 3 giữ id của cả bài (tờ tự đánh số sẽ ra h-vi-du, trùng tờ 1).
    await expect(page.locator('[data-sheet="1"] h3')).toHaveAttribute('id', 'h-vi-du');
    await expect(page.locator('[data-sheet="3"] h3')).toHaveAttribute('id', 'h-vi-du-1');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const box = await sheets.first().boundingBox();
    const viewport = page.viewportSize()!;
    expect(box!.width).toBeLessThanOrEqual(viewport.width);
    if (!isMobile()) {
      // Tờ A4 thu nhỏ theo bề rộng nhưng giữ tỉ lệ (cao ≥ 1123/794 lần rộng).
      expect(box!.height / box!.width).toBeGreaterThanOrEqual(1123 / 794 - 0.02);
    }
  });

  test('hai trang cạnh nhau từ 1280px; nút tắt chế độ trang ghi ?layout=flow', async ({ page }) => {
    await page.goto(url);
    await expect(page.locator('[data-sheet]')).toHaveCount(3);
    const spread = page.getByRole('button', { name: 'Hai trang cạnh nhau' });
    if (isMobile()) {
      await expect(spread).toHaveCount(0);
    } else {
      await spread.click();
      const [a, b] = await Promise.all([
        page.locator('[data-sheet="1"]').boundingBox(),
        page.locator('[data-sheet="2"]').boundingBox(),
      ]);
      expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
      expect(b!.x).toBeGreaterThan(a!.x + a!.width - 1);
      await page.getByRole('button', { name: 'Một trang' }).click();
    }
    await page.locator('[data-paged-bar]').getByRole('button', { name: 'Xem liền mạch' }).click();
    await expect(page).toHaveURL(/\?layout=flow/);
    await expect(page.locator('[data-sheet]')).toHaveCount(0);
    await expect(page.locator('[data-pagebreak]')).toHaveCount(2);
    await page.reload();
    await expect(page.locator('[data-lesson-body]')).toHaveAttribute('data-view', 'flow');
  });

  test('giả lập in: mỗi tờ một trang, không thu nhỏ, khung app ẩn; nút In / Lưu PDF gọi print()', async ({
    page,
  }) => {
    await page.goto(url);
    await expect(page.locator('[data-sheet]')).toHaveCount(3);
    await page.evaluate(() => {
      (window as unknown as { svPrinted: number }).svPrinted = 0;
      window.print = () => {
        (window as unknown as { svPrinted: number }).svPrinted++;
      };
    });
    await page.getByRole('button', { name: 'In / Lưu PDF' }).click();
    expect(await page.evaluate(() => (window as unknown as { svPrinted: number }).svPrinted)).toBe(
      1,
    );

    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('toolbar', { name: 'Công cụ đọc' })).toBeHidden();
    await expect(page.locator('[data-paged-bar]')).toBeHidden();
    const styles = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('[data-sheet]')).map((el) => {
        const cs = getComputedStyle(el);
        const grid = el.parentElement ? getComputedStyle(el.parentElement) : null;
        return {
          breakAfter: cs.breakAfter,
          borderTop: cs.borderTopWidth,
          zoom: grid ? grid.zoom : '1',
        };
      }),
    );
    expect(styles.map((s) => s.breakAfter)).toEqual(['page', 'page', 'auto']);
    for (const s of styles) {
      expect(s.borderTop).toBe('0px');
      expect(s.zoom).toBe('1');
    }
    await page.emulateMedia({ media: 'screen' });
  });

  test('dấu trang của khách còn sau khi tải lại (lưu trên máy)', async ({ page }) => {
    await page.goto(`${url}?layout=flow`);
    await expect(page.locator('[data-lesson-body] h2').first()).toBeVisible();
    await page.locator('[data-bookmark-list-open]').click();
    const dialog = page.getByRole('dialog', { name: 'Dấu trang' });
    await expect(dialog.getByText('Chưa có dấu trang nào trong mục này.')).toBeVisible();
    await dialog.getByRole('button', { name: /^Đánh dấu/ }).click();
    await expect(dialog.locator('[data-bookmark-list] li')).toHaveCount(1);
    await expect(dialog.getByText(/chỉ lưu trên trình duyệt này/)).toBeVisible();

    await page.reload();
    await expect(page.locator('[data-lesson-body] h2').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dấu trang (1)' })).toBeVisible();
    await page.locator('[data-bookmark-list-open]').click();
    await expect(
      page.getByRole('dialog', { name: 'Dấu trang' }).locator('[data-bookmark-list] li'),
    ).toHaveCount(1);
  });

  test('dấu trang của tài khoản: lưu trên server, còn sau khi tải lại và ở trình duyệt khác', async ({
    page,
    browser,
  }) => {
    await login(page, MEMBER, url);
    // Đứng ở mục "Phần hai" rồi mới đánh dấu (dấu trang "Đầu bài" không có neo trên URL).
    await page.goto(`${url}#h-phan-hai`);
    await expect(page.locator('[data-sheet]')).toHaveCount(3);
    await page.locator('[data-bookmark-list-open]').click();
    const dialog = page.getByRole('dialog', { name: 'Dấu trang' });
    await expect(dialog.getByText(/chỉ bạn xem được/)).toBeVisible();
    const before = await dialog.locator('[data-bookmark-list] li').count();
    await dialog.getByRole('button', { name: 'Đánh dấu “Phần hai”' }).click();
    await expect(dialog.locator('[data-bookmark-list] li')).toHaveCount(before + 1);

    await page.reload();
    await page.locator('[data-bookmark-list-open]').click();
    await expect(
      page.getByRole('dialog', { name: 'Dấu trang' }).locator('[data-bookmark-list] li'),
    ).toHaveCount(before + 1);

    // Trình duyệt khác, cùng tài khoản: thấy cùng dấu trang (không phải localStorage).
    const other = await browser.newContext({ viewport: page.viewportSize()! });
    const page2 = await other.newPage();
    await login(page2, MEMBER, url);
    await page2.locator('[data-bookmark-list-open]').click();
    const dialog2 = page2.getByRole('dialog', { name: 'Dấu trang' });
    await expect(dialog2.locator('[data-bookmark-list] li')).toHaveCount(before + 1);
    // Mở dấu trang: nhảy tới mục (neo trên URL).
    await dialog2.locator('[data-bookmark-list] li button').first().click();
    await expect(page2).toHaveURL(/#h-phan-hai$/);
    await other.close();
  });
});
