import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { parseQuizInput } from '../../src/formats';
import { purgeItem } from './support/trash';

// P6-20 (D-40): PWA + quiz offline. Chạy trên bản build (vite preview), cần service worker thật.
// Playwright mặc định cho phép SW (serviceWorkers 'allow'); ghi rõ để không phụ thuộc cấu hình chung.
test.use({ serviceWorkers: 'allow' });

const API = process.env.VITE_SUPABASE_URL ?? 'http://localhost:54321';
const KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const PASSWORD = 'Matkhau123!';
const QUIZ = '/s/triet-hoc/trac-nghiem';
const QUIZ_TITLE = 'Trắc nghiệm ôn tập';
const PASSWORD_SPACE = 'b0000000-0000-4000-8000-000000000002'; // kinh-te-vi-mo, mật khẩu matkhau1

/** Mở trang, đợi SW chạy rồi tải lại một lần để SW điều khiển trang (không dùng clientsClaim). */
async function openControlled(page: Page, path: string) {
  await page.goto(path);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
}

/** Key trong bảng `quizzes` của IndexedDB 'studyvault' (bản lưu offline). */
async function offlineKeys(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const req = indexedDB.open('studyvault');
        req.onerror = () => resolve([]);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('quizzes')) {
            db.close();
            resolve([]);
            return;
          }
          const keys = db.transaction('quizzes', 'readonly').objectStore('quizzes').getAllKeys();
          keys.onsuccess = () => {
            db.close();
            resolve(keys.result.map(String));
          };
          keys.onerror = () => resolve([]);
        };
      }),
  );
}

async function sessionUid(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)!;
      if (!/^sb-.*-auth-token$/.test(key)) continue;
      try {
        return (
          (JSON.parse(localStorage.getItem(key)!) as { user?: { id?: string } }).user?.id ?? null
        );
      } catch {
        return null;
      }
    }
    return null;
  });
}

async function expectQuizSetup(page: Page, title: string) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(page.getByRole('button', { name: 'Bắt đầu' })).toBeVisible();
}

async function expectOfflineUnavailable(page: Page) {
  await expect(page.getByText('Không kết nối được máy chủ', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bắt đầu' })).toHaveCount(0);
}

test('service worker đăng ký; cache không chứa URL khác origin (stvapi, stvfiles…)', async ({
  page,
  baseURL,
}) => {
  await openControlled(page, '/');
  const reg = await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    return r?.active?.scriptURL ?? null;
  });
  expect(reg).toMatch(/\/sw\.js$/);
  const manifest = await page.request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBeTruthy();
  expect(await manifest.json()).toMatchObject({
    lang: 'vi',
    display: 'standalone',
    start_url: '/',
  });

  const urls = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      out.push(...(await cache.keys()).map((r) => r.url));
    }
    return out;
  });
  expect(urls.length).toBeGreaterThan(10);
  const origin = new URL(baseURL!).origin;
  expect(urls.filter((u) => !u.startsWith(origin))).toEqual([]);
  expect(
    urls.filter((u) => /stvapi|stvfiles|stvsandbox|challenges\.cloudflare|:54321/.test(u)),
  ).toEqual([]);
  // Không precache Mermaid / Shiki / pdf.js.
  expect(urls.filter((u) => /mermaid|highlighter|pdfjs|\/pdfjs\//.test(u))).toEqual([]);
});

test.describe('quiz offline (cần Supabase local có seed)', () => {
  test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

  test('khách mở quiz, mất mạng, tải lại: làm được từ bản lưu', async ({ page, context }) => {
    await openControlled(page, QUIZ);
    await expectQuizSetup(page, QUIZ_TITLE);
    await expect.poll(() => offlineKeys(page)).toContainEqual(expect.stringMatching(/^guest:/));

    await context.setOffline(true);
    try {
      await page.reload();
      await expectQuizSetup(page, QUIZ_TITLE);
      await expect(page.getByText('Đang dùng bản đã lưu lúc', { exact: false })).toBeVisible();
      await page.getByRole('button', { name: 'Bắt đầu' }).click();
      await expect(page).toHaveURL(/view=play/);
      await expect(page.getByRole('radio').or(page.getByRole('checkbox')).first()).toBeVisible();

      // Trang không gian khi mất mạng: liệt kê quiz đã lưu thay vì skeleton mãi.
      await page.goto('/s/triet-hoc');
      await expect(page.getByRole('link', { name: new RegExp(QUIZ_TITLE) })).toBeVisible();

      // Trang chủ (start_url của bản cài, không có thanh địa chỉ): nút "Quiz đã lưu" mở được quiz.
      await page.goto('/');
      await page.getByRole('button', { name: /Đang offline · \d+ quiz đã lưu/ }).click();
      const dialog = page.getByRole('dialog', { name: 'Quiz đã lưu trên máy này' });
      await dialog.getByRole('link', { name: new RegExp(QUIZ_TITLE) }).click();
      await expect(page).toHaveURL(new RegExp(`${QUIZ}$`));
      await expectQuizSetup(page, QUIZ_TITLE);
    } finally {
      await context.setOffline(false);
    }
  });

  test('người thứ hai trên cùng máy không thấy bản của người trước; đăng xuất xoá bản lưu', async ({
    page,
    context,
  }) => {
    await page.goto(`/login?next=${encodeURIComponent(QUIZ)}`);
    await page.getByLabel('Email').fill('member@studyvault.test');
    await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${QUIZ}$`));
    await openControlled(page, QUIZ);
    await expectQuizSetup(page, QUIZ_TITLE);
    const member = await sessionUid(page);
    expect(member).toBeTruthy();
    await expect
      .poll(() => offlineKeys(page))
      .toContainEqual(`${member}:c0000000-0000-4000-8000-000000000010`);

    // Đăng xuất → bản của member bị xoá; khách (không phiên) mất mạng thì không có gì để mở.
    // Đăng xuất ở trang chủ: đứng ở trang quiz thì quiz (công khai) tải lại với danh tính khách và
    // lưu một bản "guest:" hợp lệ, làm phép kiểm "không còn bản nào" chập chờn.
    await page.goto('/');
    await page.getByRole('button', { name: 'Mở menu tài khoản' }).click();
    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
    await expect(page.getByRole('link', { name: 'Đăng nhập' }).first()).toBeVisible();
    await expect.poll(() => offlineKeys(page)).toEqual([]);

    await context.setOffline(true);
    try {
      await page.goto(QUIZ);
      await expectOfflineUnavailable(page);
    } finally {
      await context.setOffline(false);
    }
  });

  test('tài khoản thứ hai trên cùng máy không đọc được bản lưu của tài khoản trước, và bản đó bị dọn', async ({
    page,
    context,
    request,
  }) => {
    await page.goto(`/login?next=${encodeURIComponent(QUIZ)}`);
    await page.getByLabel('Email').fill('member@studyvault.test');
    await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${QUIZ}$`));
    await openControlled(page, QUIZ);
    await expectQuizSetup(page, QUIZ_TITLE);
    const member = await sessionUid(page);
    const memberKey = `${member}:c0000000-0000-4000-8000-000000000010`;
    await expect.poll(() => offlineKeys(page)).toContainEqual(memberKey);

    // Phiên của admin thay chỗ phiên member trong localStorage (không có SIGNED_OUT nào chạy).
    // Lần mở sau biết danh tính là admin (phiên còn lưu, kể cả khi mất mạng) nên dọn bản lưu của
    // mọi danh tính khác (review bảo mật đóng Phase 6).
    const login = await request.post(`${API}/auth/v1/token?grant_type=password`, {
      headers: { apikey: KEY },
      data: { email: 'admin@studyvault.test', password: PASSWORD },
    });
    expect(login.ok()).toBeTruthy();
    const adminSession = await login.text();
    await page.evaluate((session) => {
      for (const key of Object.keys(localStorage)) {
        if (/^sb-.*-auth-token$/.test(key)) localStorage.setItem(key, session);
      }
    }, adminSession);
    const admin = await sessionUid(page);
    expect(admin).toBeTruthy();
    expect(admin).not.toBe(member);

    await context.setOffline(true);
    try {
      await page.reload();
      await expectOfflineUnavailable(page);
      await expect(page.getByRole('button', { name: /quiz đã lưu/ })).toHaveCount(0);
      await expect.poll(() => offlineKeys(page)).not.toContainEqual(memberKey);
    } finally {
      await context.setOffline(false);
    }
  });

  test('bản lưu của phiên ẩn danh (mở khoá mật khẩu) không còn thấy khi phiên bị xoá', async ({
    page,
    context,
    request,
  }) => {
    const { id, slug, cleanup } = await createPasswordSpaceQuiz(request);
    const path = `/s/kinh-te-vi-mo/${slug}`;
    try {
      await page.goto('/s/kinh-te-vi-mo');
      await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill('matkhau1');
      await page.getByRole('button', { name: 'Mở khoá' }).click();
      await expect(page.getByText('Đề cương ôn tập')).toBeVisible();
      await openControlled(page, path);
      await expectQuizSetup(page, 'Quiz offline E2E');
      const anon = await sessionUid(page);
      expect(anon).toBeTruthy();
      await expect.poll(() => offlineKeys(page)).toContainEqual(`${anon}:${id}`);

      // Cùng phiên ẩn danh: mất mạng vẫn mở được.
      await context.setOffline(true);
      await page.reload();
      await expectQuizSetup(page, 'Quiz offline E2E');

      // Phiên bị xoá (xoá dữ liệu trang / hết phiên): danh tính thành khách → không thấy bản lưu.
      await page.evaluate(() => {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith('sb-')) localStorage.removeItem(key);
        }
      });
      await page.reload();
      await expectOfflineUnavailable(page);
    } finally {
      await context.setOffline(false);
      await cleanup();
    }
  });
});

/** Tạo một quiz đã xuất bản trong không gian có mật khẩu (admin, REST), xoá khi xong. */
async function createPasswordSpaceQuiz(request: APIRequestContext) {
  const login = await request.post(`${API}/auth/v1/token?grant_type=password`, {
    headers: { apikey: KEY },
    data: { email: 'admin@studyvault.test', password: PASSWORD },
  });
  expect(login.ok()).toBeTruthy();
  const { access_token: token } = (await login.json()) as { access_token: string };
  const headers = { apikey: KEY, Authorization: `Bearer ${token}` };
  const slug = `quiz-offline-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const created = await request.post(`${API}/rest/v1/items`, {
    headers: { ...headers, Prefer: 'return=representation' },
    data: {
      space_id: PASSWORD_SPACE,
      type: 'quiz',
      slug,
      title: 'Quiz offline E2E',
      status: 'published',
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const [{ id }] = (await created.json()) as { id: string }[];
  const parsed = parseQuizInput(
    JSON.stringify({
      format: 'studyvault.quiz',
      version: 1,
      title: 'Quiz offline E2E',
      sections: [
        {
          key: 'p1',
          title: 'Phần 1',
          questions: [
            { n: 1, stem: 'Câu offline một', options: ['Một', 'Hai'], answer: 'A' },
            { n: 2, stem: 'Câu offline hai', options: ['Ba', 'Bốn'], answer: 'B' },
          ],
        },
      ],
    }),
  );
  expect(parsed.errors).toEqual([]);
  const imported = await request.post(`${API}/rest/v1/rpc/import_quiz`, {
    headers,
    data: { p_item_id: id, p_payload: parsed.data, p_mode: 'replace_all' },
  });
  expect(imported.ok(), await imported.text()).toBeTruthy();
  return {
    id,
    slug,
    cleanup: async () => {
      // 022_lockdown: client không xoá thẳng bảng items; vào thùng rác rồi xoá vĩnh viễn.
      await purgeItem({ api: API, key: KEY, bearer: token }, id);
    },
  };
}
