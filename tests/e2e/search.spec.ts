import { expect, test, type Page } from '@playwright/test';

// P6-10 (W6, D-45): tìm kiếm toàn site. Chạy trên Supabase local có seed và migration 019_search
// (E2E_SUPABASE=1). Spec tự tạo (admin, REST) một không gian công khai có bài học với heading +
// một không gian công khai không liệt kê, cùng chứa một từ riêng; xoá hẳn ở cuối.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');
test.describe.configure({ mode: 'serial' });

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

const stamp = `${Date.now()}`;
// Từ riêng của lần chạy (chỉ chữ thường a–z: tsvector 'simple' giữ nguyên một từ).
const WORD = `kvasir${stamp
  .slice(-6)
  .split('')
  .map((d) => String.fromCharCode(97 + Number(d)))
  .join('')}`;
const LISTED = { slug: `e2e-search-${stamp}`, title: `Tìm kiếm E2E ${stamp}` };
const UNLISTED = { slug: `e2e-search-u-${stamp}`, title: `Ẩn ${WORD} ${stamp}` };
const LESSON = { slug: 'bai-tim', title: 'Bài để tìm' };
const created: { listed: string | null; unlisted: string | null } = {
  listed: null,
  unlisted: null,
};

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

async function rpc(fn: string, args: Record<string, unknown>, bearer: string) {
  return rest(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }, bearer);
}

async function insertRow(table: string, row: Record<string, unknown>, bearer: string) {
  const rows = (await rest(
    `${table}?select=id`,
    { method: 'POST', headers: { prefer: 'return=representation' }, body: JSON.stringify(row) },
    bearer,
  )) as { id: string }[];
  return rows[0]!.id;
}

async function login(page: Page, email: string, next = '/') {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${next.replace(/[/?]/g, '\\$&')}$`));
}

test.beforeAll(async () => {
  const admin = await token(ADMIN);
  created.listed = await insertRow(
    'spaces',
    { ...LISTED, visibility: 'public', status: 'published' },
    admin,
  );
  created.unlisted = await insertRow(
    'spaces',
    { ...UNLISTED, visibility: 'public', status: 'published', listed: false },
    admin,
  );
  const lesson = await insertRow(
    'items',
    { space_id: created.listed, type: 'lesson', ...LESSON, status: 'published' },
    admin,
  );
  await rpc(
    'save_lesson',
    {
      p_item_id: lesson,
      p_lesson: {
        body_md: `# Mở đầu\n\nGiới thiệu.\n\n## Mục tiêu học\n\nĐoạn này nói về **${WORD}** và vật chất.\n`,
        toc: [{ depth: 2, text: 'Mục tiêu học', slug: 'muc-tieu-hoc' }],
        reading_minutes: 1,
      },
    },
    admin,
  );
});

test.afterAll(async () => {
  const admin = await token(ADMIN);
  for (const id of [created.listed, created.unlisted]) {
    if (!id) continue;
    await rpc('trash_space', { p_space_id: id }, admin).catch(() => null);
    await rpc('purge_space', { p_space_id: id }, admin).catch(() => null);
  }
});

test('phím / mở trang tìm; tìm không dấu thấy không gian có dấu', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Tìm kiếm', exact: true })).toBeVisible();
  await page.keyboard.press('/');
  await expect(page).toHaveURL(/\/search$/);
  const box = page.getByRole('searchbox', { name: 'Tìm trong nội dung' });
  await expect(box).toBeFocused();
  await box.fill('triet hoc');
  await expect(page).toHaveURL(/[?&]q=triet\+hoc/);
  const spaces = page.getByRole('region', { name: /^Không gian \(\d+\)$/ });
  await expect(spaces.getByRole('link', { name: /Triết học Mác – Lênin/ })).toBeVisible();
});

test('câu hỏi mở Kho đáp án của quiz', async ({ page }) => {
  await page.goto('/search?q=vat%20chat&type=question');
  await expect(page.getByRole('button', { name: 'Câu hỏi' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const first = page
    .getByRole('region', { name: /^Câu hỏi \(\d+\)$/ })
    .getByRole('link')
    .first();
  await expect(first).toHaveAttribute('href', /\/s\/triet-hoc\/trac-nghiem\?view=bank&q=/);
  await first.click();
  await expect(page).toHaveURL(/view=bank/);
  await expect(page.getByRole('searchbox', { name: 'Tìm câu hỏi' })).toBeVisible();
});

test('bài học: đoạn trích + mục, link tới heading; không gian không liệt kê ẩn với khách', async ({
  page,
}) => {
  await page.goto(`/search?q=${WORD}`);
  const lessons = page.getByRole('region', { name: 'Bài học (1)' });
  await expect(lessons.getByText('Mục: Mục tiêu học')).toBeVisible();
  const link = lessons.getByRole('link');
  await expect(link).toHaveAttribute('href', `/s/${LISTED.slug}/${LESSON.slug}#h-muc-tieu-hoc`);
  await expect(link.locator('mark').first()).toHaveText(WORD);
  await expect(page.getByText(UNLISTED.title)).toHaveCount(0);

  await link.click();
  await expect(page).toHaveURL(new RegExp(`/s/${LISTED.slug}/${LESSON.slug}#h-muc-tieu-hoc$`));
  await expect(page.getByRole('heading', { name: 'Mục tiêu học' })).toBeVisible();
});

test('admin thấy không gian không liệt kê; lọc theo không gian nằm trên URL', async ({ page }) => {
  await login(page, ADMIN, `/search?q=${WORD}`);
  const spaces = page.getByRole('region', { name: /^Không gian \(\d+\)$/ });
  await expect(spaces.getByRole('link', { name: new RegExp(UNLISTED.title) })).toBeVisible();
  await page
    .getByRole('listitem')
    .filter({ hasText: UNLISTED.title })
    .getByRole('button', { name: 'Chỉ tìm trong không gian này' })
    .click();
  await expect(page).toHaveURL(new RegExp(`space=${created.unlisted}`));
  await expect(page.getByText(`Chỉ trong: ${UNLISTED.title}`)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Bài học (1)' })).toHaveCount(0);
});

test('375px: không tràn ngang, nút lọc đủ vùng chạm', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile', 'Chỉ kiểm ở 375px');
  await page.goto('/search?q=triet');
  await expect(page.getByText(/kết quả$/).first()).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  for (const name of ['Tất cả', 'Không gian', 'Câu hỏi']) {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  // Tên site dài 60 ký tự (giới hạn site_name) cạnh nút tìm kiếm: header vẫn một hàng h-14, tên
  // bị cắt "…", trang không tràn ngang (review W6).
  const name = page.locator('header a[href="/"] span').first();
  await name.evaluate((el) => {
    el.textContent = 'Thư viện tài liệu học tập của lớp '.repeat(2).slice(0, 60);
  });
  expect(await name.evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis');
  const row = page.locator('header > div').first();
  expect(await row.evaluate((el) => el.getBoundingClientRect().height)).toBe(56);
  await expect(
    page.locator('header').getByRole('link', { name: 'Tìm kiếm', exact: true }),
  ).toBeInViewport();
  const overflow2 = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow2).toBeLessThanOrEqual(0);
});
