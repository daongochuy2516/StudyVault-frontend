/// <reference lib="dom" />
// page.evaluate chạy trong trình duyệt: cần kiểu DOM (tsconfig.node chỉ có lib ES).
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { makePdf } from '../../src/components/pdf/testing/makePdf';
import { purgeItemsWhere } from './support/trash';

// P4-33: bài học (soạn → lưu → người đọc nhảy theo mục lục), mục PDF / HTML, wizard nhập bài học
// SVLF. Chạy trên Supabase local có seed (E2E_SUPABASE=1).
//
// R2 GIẢ: Supabase local / stack thử không có khoá R2 (Edge Function `files` trả
// storage_not_configured), và e2e không được ghi vào bucket thật. Spec chặn hai chỗ chạm R2:
//   - POST /functions/v1/files: quyền vẫn do Postgres quyết định (gọi thật các hàm
//     readable_content_objects / can_write_content_object / can_delete_content_object bằng JWT của
//     trình duyệt), chỉ phần ký URL được thay bằng URL giả;
//   - https://stvfiles.…/o/…: PUT lưu bytes vào bộ nhớ, GET trả lại.
// Mọi RPC còn lại (save_lesson, set_item_file, register_asset, get_lesson…) chạy thật.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

// CI đặt VITE_SUPABASE_URL / _KEY vào môi trường (cũng là thứ bản build dùng); chạy tay thì mặc định
// Supabase local của CLI.
const API = (
  process.env.E2E_SUPABASE_URL ??
  process.env.VITE_SUPABASE_URL ??
  'http://localhost:54321'
).replace(/\/$/, '');
const PUBLISHABLE_KEY =
  process.env.E2E_SUPABASE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const FILES_ORIGIN = 'https://stvfiles.daongochuy.qzz.io';
const PASSWORD = 'Matkhau123!';
const ADMIN = 'admin@studyvault.test';
/** Không gian công khai đã xuất bản (seed). */
const PUBLIC_SPACE = 'b0000000-0000-4000-8000-000000000001';
const PUBLIC_SLUG = 'triet-hoc';
/** Không gian nháp (seed): bài nhập bằng wizard không lộ ra ngoài. */
const DRAFT_SPACE = 'b0000000-0000-4000-8000-000000000005';
const FENCE = '```';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,HEAD,PUT,OPTIONS',
  'Access-Control-Expose-Headers': '*',
};

// ---- R2 giả ---------------------------------------------------------------------------------

/** Bytes đã "tải lên", theo đường dẫn trong khu content. Dùng chung mọi context của một worker. */
const objects = new Map<string, { body: Buffer; type: string }>();

async function rpc(fn: string, args: unknown, headers: Record<string, string>) {
  const res = await fetch(`${API}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: headers.apikey ?? PUBLISHABLE_KEY,
      authorization: headers.authorization ?? `Bearer ${PUBLISHABLE_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  return { ok: res.ok, data: (await res.json().catch(() => null)) as unknown };
}

const objectUrl = (path: string) => `${FILES_ORIGIN}/o/studyvault/content/${path}?X-Amz-E2E=1`;

async function fakeR2(context: BrowserContext) {
  await context.route('**/functions/v1/files', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const headers = req.headers();
    const body = req.postDataJSON() as Record<string, unknown>;
    const reply = (status: number, data: unknown) =>
      route.fulfill({ status, headers: CORS, contentType: 'application/json', json: data });

    if (body.action === 'sign-download') {
      const r = await rpc('readable_content_objects', { p_paths: body.paths }, headers);
      if (!r.ok) return reply(401, { error: 'unauthorized' });
      const urls = Object.fromEntries((r.data as string[]).map((p) => [p, objectUrl(p)]));
      return reply(200, { urls, expiresIn: 3600 });
    }
    if (body.action === 'sign-upload') {
      const path = String(body.path);
      const r = await rpc('can_write_content_object', { p_path: path }, headers);
      if (r.data !== true) return reply(403, { error: 'forbidden' });
      return reply(200, {
        url: objectUrl(path),
        method: 'PUT',
        headers: { 'content-type': String(body.contentType) },
        expiresIn: 600,
        publicUrl: null,
      });
    }
    if (body.action === 'delete') {
      const list = body.paths as string[];
      for (const p of list) {
        const r = await rpc('can_delete_content_object', { p_path: p }, headers);
        if (r.data !== true) return reply(403, { error: 'forbidden' });
      }
      for (const p of list) objects.delete(p);
      return reply(200, { deleted: list.length });
    }
    return reply(400, { error: 'unknown_action' });
  });

  await context.route(`${FILES_ORIGIN}/o/**`, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const path = decodeURIComponent(new URL(req.url()).pathname).replace(
      /^\/o\/studyvault\/content\//,
      '',
    );
    if (req.method() === 'PUT') {
      objects.set(path, {
        body: req.postDataBuffer() ?? Buffer.alloc(0),
        type: req.headers()['content-type'] ?? 'application/octet-stream',
      });
      return route.fulfill({ status: 200, headers: CORS, body: '' });
    }
    const obj = objects.get(path);
    if (!obj) return route.fulfill({ status: 404, headers: CORS, body: 'not found' });
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': obj.type, 'content-length': String(obj.body.length) },
      body: obj.body,
    });
  });
}

// ---- Tiện ích ---------------------------------------------------------------------------------

async function login(page: Page, email: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(next.replace(/[/?]/g, '\\$&')));
}

/**
 * Dọn mục test tạo ra bằng quyền admin, như nút Xoá của tab Mục: 022_lockdown không cho xoá thẳng
 * bảng items nữa nên đi trash_item → purge_item.
 */
async function deleteItemsBySlug(slugs: string[]) {
  if (slugs.length === 0) return;
  const auth = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email: ADMIN, password: PASSWORD }),
  });
  if (!auth.ok) throw new Error(`token ${ADMIN}: ${auth.status} ${await auth.text()}`);
  const { access_token } = (await auth.json()) as { access_token: string };
  const target = { api: API, key: PUBLISHABLE_KEY, bearer: access_token };
  await purgeItemsWhere(target, `slug=in.(${slugs.join(',')})`);
}

const unique = (prefix: string) =>
  `${prefix}-${test.info().project.name}-${test.info().retry}-${Date.now().toString(36)}`;

const isMobile = () => test.info().project.name === 'mobile';

/** Nội dung bài: 2 mục cấp 2 + 1 mục cấp 3, callout, công thức, code; đủ dài để phải cuộn. */
function lessonBody() {
  const filler = Array.from(
    { length: 8 },
    (_, i) =>
      `Đoạn văn thứ ${i + 1} giải thích kỹ hơn về khái niệm, có đủ chữ để chiếm vài dòng trên điện thoại và máy tính, buộc trang phải cuộn.`,
  ).join('\n\n');
  return [
    '## Khái niệm vật chất',
    '',
    filler,
    '',
    '> [!NOTE]',
    '> Vật chất là phạm trù triết học.',
    '',
    'Công thức Einstein: $E = mc^2$.',
    '',
    '## Ý thức',
    '',
    filler,
    '',
    '### Nguồn gốc xã hội',
    '',
    `${FENCE}python`,
    'print("xin chao")',
    FENCE,
    '',
    // Đủ dài sau mục cuối để heading đích cuộn được lên sát đầu khung nhìn (kiểm tra bị che).
    filler,
    '',
    filler,
  ].join('\n');
}

// ---- Bài học: soạn → lưu → người đọc ------------------------------------------------------------

test('bài học: admin soạn và lưu; khách đọc, mục lục nhảy đúng mục, callout + công thức + copy code', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const slug = unique('bai-e2e');
  try {
    await fakeR2(page.context());
    await login(page, ADMIN, `/admin/spaces/${PUBLIC_SPACE}?tab=items`);

    // Tạo mục bài học → mở thẳng trình soạn.
    await page.getByRole('button', { name: 'Thêm mục', exact: true }).first().click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Bài học/ })
      .click();
    const create = page.getByRole('dialog', { name: 'Thêm bài học' });
    await create.getByRole('textbox', { name: 'Tiêu đề' }).fill('Bài học E2E');
    await create.getByRole('textbox', { name: 'Đường dẫn' }).fill(slug);
    await create.getByRole('button', { name: 'Tạo và soạn' }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/spaces/${PUBLIC_SPACE}/lesson/`));

    // Dưới 1024px trình soạn có tab Soạn / Xem trước; ô soạn hiện sẵn ở tab Soạn.
    const body = page.getByRole('textbox', { name: 'Thân bài (Markdown)' });
    await body.fill(lessonBody());
    await expect(page.getByText(/3 mục trong mục lục/)).toBeVisible();

    // Chèn ảnh bằng nút "Chèn ảnh": nén WebP trên máy → ký upload (R2 giả) → register_asset thật →
    // chèn ![](asset:tên) ở con trỏ (cuối bài). Tên file và màu riêng mỗi lần chạy: tên asset là duy
    // nhất trong không gian, ảnh trùng sha256 thì được dùng lại (hai project chạy song song).
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 40;
      c.height = 24;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = `hsl(${Math.floor(Math.random() * 360)} 70% 50%)`;
      ctx.fillRect(0, 0, 40, 24);
      return c.toDataURL('image/png').split(',')[1]!;
    });
    await page.locator('input[type="file"][accept^="image/"]').setInputFiles({
      name: `so-do-${test.info().project.name}.png`,
      mimeType: 'image/png',
      buffer: Buffer.from(png, 'base64'),
    });
    await expect(page.getByText(/Đã tải lên ảnh “so-do-/)).toBeVisible();
    await expect(body).toHaveValue(/!\[[^\]]*\]\(asset:so-do-[a-z0-9._-]*\)\s*$/);
    // Trên điện thoại thông báo "Đã tạo bài học." nằm đè thanh Lưu dính đáy vài giây (rê chuột lên
    // thông báo thì nó dừng đếm giờ: đưa chuột ra chỗ khác rồi đợi nó tắt).
    await page.mouse.move(1, 1);
    await expect(page.getByText('Đã tạo bài học.')).toBeHidden({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(page.getByText('Đã lưu bài học.')).toBeVisible();
    await expect(
      page.getByText('Không có thay đổi chưa lưu.').or(page.getByText(/Đã lưu lúc/)),
    ).toBeVisible();

    // Xuất bản mục ở tab Mục.
    await page.getByRole('link', { name: 'Về danh sách mục' }).click();
    const row = page.locator('li[data-item-id]', { hasText: slug });
    await row.getByRole('button', { name: 'Xuất bản mục' }).click();
    await expect(row.getByRole('button', { name: 'Chuyển mục về nháp' })).toBeVisible();

    // ---- Khách (context mới, chưa đăng nhập) ----
    const guestCtx = await browser.newContext({
      viewport: page.viewportSize() ?? undefined,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    try {
      await fakeR2(guestCtx);
      const guest = await guestCtx.newPage();
      const errors: string[] = [];
      guest.on('pageerror', (e) => errors.push(e.message));
      await guest.goto(`/s/${PUBLIC_SLUG}/${slug}`);
      await expect(guest.getByRole('heading', { level: 1, name: 'Bài học E2E' })).toBeVisible();
      const article = guest.locator('[data-lesson-body]');
      await expect(article.locator('aside[data-callout="note"]')).toContainText(
        'phạm trù triết học',
      );
      await expect(article.locator('.katex').first()).toBeVisible();
      // Ảnh asset: qua URL đã ký (R2 giả), tải được thật.
      const img = article.locator(`img[src^="${FILES_ORIGIN}/o/"]`);
      await expect(img).toHaveCount(1);
      await img.scrollIntoViewIfNeeded({ timeout: 10_000 });
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(40);
      await guest.evaluate(() => window.scrollTo(0, 0));

      // Mục lục: thanh bên (≥1024px) hoặc bottom sheet (điện thoại).
      if (isMobile()) {
        await guest.getByRole('button', { name: 'Mở mục lục' }).click();
        const sheet = guest.getByRole('dialog', { name: 'Mục lục' });
        await sheet.getByRole('link', { name: 'Nguồn gốc xã hội' }).click();
        await expect(sheet).toBeHidden();
      } else {
        await guest
          .getByRole('navigation')
          .or(guest.locator('aside'))
          .getByRole('link', { name: 'Nguồn gốc xã hội' })
          .first()
          .click();
      }
      const target = guest.locator('#h-nguon-goc-xa-hoi');
      await expect(target).toBeInViewport();
      await expect(guest).toHaveURL(/#h-nguon-goc-xa-hoi$/);
      // Heading đích không bị header / thanh công cụ dính che: đợi cuộn (mượt) dừng hẳn rồi mới
      // xem điểm giữa heading có phải chính nó không (đang cuộn thì heading có lúc lướt qua chỗ
      // không bị che).
      await expect
        .poll(async () => {
          const before = await guest.evaluate(() => window.scrollY);
          await guest.waitForTimeout(250);
          return (await guest.evaluate(() => window.scrollY)) === before;
        })
        .toBe(true);
      const covered = await target.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(
          r.left + Math.min(r.width / 2, 40),
          r.top + r.height / 2,
        );
        return hit === null || !el.contains(hit);
      });
      expect(covered, 'heading đích bị thanh dính che').toBe(false);

      // Code: tô màu (Shiki tải lười) + nút copy.
      const code = article.locator('pre').filter({ hasText: 'print("xin chao")' });
      await code.scrollIntoViewIfNeeded();
      const copy = article.getByRole('button', { name: 'Copy code' }).first();
      await copy.click();
      await expect(
        article.getByRole('button', { name: 'Đã copy' }).or(guest.getByText('Đã copy')).first(),
      ).toBeVisible();
      expect(await guest.evaluate(() => navigator.clipboard.readText())).toContain(
        'print("xin chao")',
      );
      expect(errors).toEqual([]);
    } finally {
      await guestCtx.close();
    }
  } finally {
    await deleteItemsBySlug([slug]);
  }
});

// ---- PDF ------------------------------------------------------------------------------------

test('mục PDF: admin tải file lên (R2 giả), khách mở và chuyển trang', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const slug = unique('pdf-e2e');
  try {
    await fakeR2(page.context());
    await login(page, ADMIN, `/admin/spaces/${PUBLIC_SPACE}?tab=items`);
    await page.getByRole('button', { name: 'Thêm mục', exact: true }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: /^PDF/ }).click();
    const form = page.getByRole('dialog', { name: 'Thêm tài liệu PDF' });
    await form.getByRole('textbox', { name: 'Tiêu đề' }).fill('Đề thi E2E');
    await form.getByRole('textbox', { name: 'Đường dẫn' }).fill(slug);
    const pdf = Buffer.from(
      makePdf([1, 2, 3].map((n) => ({ lines: [`Page ${n}`, 'StudyVault e2e'] }))),
    );
    await form
      .locator('input[type="file"]')
      .setInputFiles({ name: 'de-thi.pdf', mimeType: 'application/pdf', buffer: pdf });
    await expect(form.getByText(/3 trang/)).toBeVisible();
    await form.getByRole('switch', { name: 'Xuất bản' }).click();
    await form.getByRole('button', { name: 'Thêm mục', exact: true }).click();
    await expect(page.getByText('Đã thêm “Đề thi E2E”.')).toBeVisible();

    const guestCtx = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
    try {
      await fakeR2(guestCtx);
      const guest = await guestCtx.newPage();
      await guest.goto(`/s/${PUBLIC_SLUG}/${slug}`);
      const viewer = guest.getByRole('region', { name: 'Trình xem PDF: Đề thi E2E' });
      await expect(viewer).toBeVisible();
      const pageInput = viewer.getByRole('textbox', { name: /Trang hiện tại/ });
      await expect(pageInput).toHaveValue('1', { timeout: 15_000 });
      // Điện thoại không có nút Trang sau (chỉ ô số trang + cuộn); máy tính có cả hai.
      if (isMobile()) {
        await pageInput.fill('2');
        await pageInput.press('Enter');
      } else {
        await viewer.getByRole('button', { name: 'Trang sau' }).click();
      }
      await expect(pageInput).toHaveValue('2');
      await expect(guest).toHaveURL(/[?&]page=2/);
      // Trang trên URL giữ qua lần tải lại.
      await guest.reload();
      await expect(pageInput).toHaveValue('2', { timeout: 15_000 });
    } finally {
      await guestCtx.close();
    }
  } finally {
    await deleteItemsBySlug([slug]);
  }
});

// ---- HTML -----------------------------------------------------------------------------------

test('mục HTML: admin tải trang lên (R2 giả), khách mở trong khung cách ly', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const slug = unique('html-e2e');
  try {
    await fakeR2(page.context());
    await login(page, ADMIN, `/admin/spaces/${PUBLIC_SPACE}?tab=items`);
    await page.getByRole('button', { name: 'Thêm mục', exact: true }).first().click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Trang HTML/ })
      .click();
    const form = page.getByRole('dialog', { name: 'Thêm trang HTML' });
    await form.getByRole('textbox', { name: 'Tiêu đề' }).fill('Trang E2E');
    await form.getByRole('textbox', { name: 'Đường dẫn' }).fill(slug);
    const html =
      '<!doctype html><html><head><meta charset="utf-8"><title>x</title></head><body><h1>Xin chào khung cách ly</h1></body></html>';
    await form
      .locator('input[type="file"]')
      .setInputFiles({ name: 'trang.html', mimeType: 'text/html', buffer: Buffer.from(html) });
    await expect(form.getByText(/Đã chọn: trang\.html/)).toBeVisible();
    await form.getByRole('switch', { name: 'Xuất bản' }).click();
    await form.getByRole('button', { name: 'Thêm mục', exact: true }).click();
    await expect(page.getByText('Đã thêm “Trang E2E”.')).toBeVisible();

    const guestCtx = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
    try {
      await fakeR2(guestCtx);
      const guest = await guestCtx.newPage();
      await guest.goto(`/s/${PUBLIC_SLUG}/${slug}`);
      const region = guest.getByRole('region', { name: 'Trang HTML: Trang E2E' });
      await expect(region).toBeVisible();
      const frame = region.locator('iframe');
      await expect(frame).toHaveAttribute('sandbox', /allow-scripts/);
      await expect(frame).not.toHaveAttribute('sandbox', /allow-same-origin/);
      await expect(
        frame.contentFrame().getByRole('heading', { name: 'Xin chào khung cách ly' }),
      ).toBeVisible();
    } finally {
      await guestCtx.close();
    }
  } finally {
    await deleteItemsBySlug([slug]);
  }
});

// ---- Wizard SVLF ------------------------------------------------------------------------------

function svlfReply(title: string) {
  return [
    'Đây là bài học đã chuyển:',
    '',
    '````markdown',
    '---',
    'format: studyvault.lesson',
    'version: 1',
    `title: ${title}`,
    'summary: Bài nhập bằng wizard trong e2e.',
    'tags: [e2e, triết học]',
    '---',
    '',
    '## Phần một',
    '',
    'Nội dung phần một với công thức $a^2 + b^2 = c^2$.',
    '',
    '### Chi tiết',
    '',
    '> [!TIP]',
    '> Mẹo ôn tập.',
    '',
    '## Phần hai',
    '',
    `${FENCE}js`,
    'console.log(1);',
    FENCE,
    '````',
    '',
    'HẾT',
  ].join('\n');
}

test('wizard nhập bằng AI: dán bài học SVLF → kiểm tra → xem trước → lưu bài mới', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const slug = unique('wiz-bai');
  const title = `Bài nhập E2E ${test.info().project.name}`;
  try {
    await fakeR2(page.context());
    await login(page, ADMIN, '/admin/import');
    await page.goto(`/admin/import?space=${DRAFT_SPACE}`);

    // Chọn mẫu "Chuyển tài liệu thành bài học" (nhóm Bài học), đi qua các bước tới Dán.
    await page.getByRole('button', { name: /Chuyển tài liệu thành bài học/ }).click();
    for (const step of ['Tuỳ chọn', 'Copy prompt', 'Dán kết quả']) {
      await page.getByRole('button', { name: `Tiếp: ${step}` }).click();
    }
    await expect(page).toHaveURL(/step=paste/);

    const box = page.getByRole('textbox', { name: 'Kết quả của Claude' });
    await box.fill(svlfReply(title));
    await expect(page.getByText(new RegExp(`Đọc được bài “${title}”`))).toBeVisible();
    await page.getByRole('button', { name: 'Thêm lô' }).click();
    await expect(page.getByText('Đã thêm lô.')).toBeVisible();

    await page.getByRole('button', { name: 'Tiếp: Kiểm tra' }).click();
    await expect(page).toHaveURL(/step=check/);
    await expect(page.getByText('Đọc được bài học, không có lỗi.')).toBeVisible();

    await page.getByRole('button', { name: 'Tiếp: Xem trước' }).click();
    await expect(page).toHaveURL(/step=preview/);
    const preview = page.locator('[data-lesson-body]');
    await expect(preview.getByRole('heading', { name: 'Phần hai' })).toBeVisible();
    await expect(preview.locator('aside[data-callout="tip"]')).toBeVisible();
    await expect(preview.locator('.katex').first()).toBeVisible();

    await page.getByRole('button', { name: 'Tiếp: Lưu' }).click();
    await expect(page).toHaveURL(/step=save/);
    await page.getByRole('radio', { name: /Bài học mới/ }).click();
    await page.getByRole('textbox', { name: 'Tiêu đề' }).fill(title);
    await page.getByRole('textbox', { name: 'Đường dẫn' }).fill(slug);
    await page.getByRole('button', { name: 'Lưu bài học' }).click();

    // Wizard ở lại bước Lưu (D-37: có nút hoàn tác); toast hiện trước khi mở trang soạn.
    await expect(page.getByText(`Đã lưu bài “${title}”.`)).toBeVisible();
    await page.getByRole('link', { name: 'Mở trang soạn bài học' }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/spaces/${DRAFT_SPACE}/lesson/`), {
      timeout: 15_000,
    });
    const editor = page.getByRole('textbox', { name: 'Thân bài (Markdown)' });
    await expect(editor).toHaveValue(/## Phần một/);
    await expect(editor).toHaveValue(/console\.log\(1\);/);
    await expect(page.getByText(/3 mục trong mục lục/)).toBeVisible();
  } finally {
    await deleteItemsBySlug([slug]);
  }
});
