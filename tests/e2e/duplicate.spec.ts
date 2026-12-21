import { expect, test, type Page } from '@playwright/test';

// P6-05 (W4, D-44): nhân bản mục / không gian. Chạy trên Supabase local có seed và migration
// 018_duplicate (E2E_SUPABASE=1). Spec tự tạo một không gian công khai đã xuất bản + mục link bằng
// REST (admin), xoá hẳn mọi không gian đã tạo ở cuối. Mục link không có file nên không cần Edge
// Function `files` (action copy được kiểm ở backend/tests/functions/files-copy.test.ts).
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
const EDITOR = 'editor@studyvault.test';
const COEDITOR = 'coeditor@studyvault.test';
// Không gian nháp của editor@ trong seed, coeditor@ cùng sửa.
const BIEN_TAP = { id: 'b0000000-0000-4000-8000-000000000006', title: 'Không gian biên tập' };

const stamp = `${Date.now()}`;
const SPACE_TITLE = `Nhân bản E2E ${stamp}`;
const SPACE_SLUG = `e2e-dup-${stamp}`;
const LINK = { slug: 'tai-lieu', title: 'Tài liệu gốc' };

const created: { spaceIds: string[]; itemId: string | null } = { spaceIds: [], itemId: null };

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

async function call(
  path: string,
  init: RequestInit,
  bearer: string,
): Promise<{ ok: boolean; status: number; body: unknown }> {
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
  return { ok: res.ok, status: res.status, body: text ? (JSON.parse(text) as unknown) : null };
}

async function rest(path: string, init: RequestInit, bearer: string): Promise<unknown> {
  const r = await call(path, init, bearer);
  if (!r.ok) throw new Error(`${path}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}

async function rpc(fn: string, args: Record<string, unknown>, bearer: string) {
  return rest(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }, bearer);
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
  const rows = (await rest(
    'spaces?select=id',
    {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({ slug: SPACE_SLUG, title: SPACE_TITLE, visibility: 'public' }),
    },
    admin,
  )) as { id: string }[];
  created.spaceIds.push(rows[0]!.id);
  created.itemId = (await rpc(
    'save_link_item',
    {
      p_space_id: rows[0]!.id,
      p_item_id: null,
      p_data: { ...LINK, status: 'published', url: 'https://example.com/goc' },
    },
    admin,
  )) as string;
  await rpc('publish_space', { p_space_id: rows[0]!.id, p_publish: true }, admin);
});

test.afterAll(async () => {
  const admin = await token(ADMIN);
  for (const id of created.spaceIds) {
    await rpc('trash_space', { p_space_id: id }, admin).catch(() => null);
    await rpc('purge_space', { p_space_id: id }, admin).catch(() => null);
  }
});

test('nhân bản mục trong tab Mục: bản sao là nháp, slug -ban-sao', async ({ page }) => {
  const spaceId = created.spaceIds[0]!;
  await login(page, ADMIN, `/admin/spaces/${spaceId}?tab=items`);
  const list = page.getByRole('list', { name: 'Các mục trong không gian' });
  await expect(list.getByText(LINK.title)).toBeVisible();

  await page.getByRole('button', { name: `Nhân bản “${LINK.title}”` }).click();
  const dialog = page.getByRole('dialog', { name: 'Nhân bản mục' });
  await expect(dialog.getByRole('textbox', { name: /Tiêu đề bản sao/ })).toHaveValue(
    `${LINK.title} (bản sao)`,
  );
  await expect(dialog.getByRole('textbox', { name: /Slug bản sao/ })).toHaveValue(
    `${LINK.slug}-ban-sao`,
  );
  await dialog.getByRole('button', { name: 'Nhân bản' }).click();
  await expect(page.getByText(`Đã nhân bản “${LINK.title} (bản sao)”.`)).toBeVisible();
  await expect(list.getByText(`${LINK.title} (bản sao)`)).toBeVisible();

  const admin = await token(ADMIN);
  const items = (await rest(
    `items?space_id=eq.${spaceId}&slug=eq.${LINK.slug}-ban-sao&select=status,links(url)`,
    { method: 'GET' },
    admin,
  )) as { status: string; links: { url: string } | null }[];
  expect(items).toEqual([{ status: 'draft', links: { url: 'https://example.com/goc' } }]);
});

test('nhân bản lại cùng slug: báo slug đã có ở ô slug', async ({ page }) => {
  const spaceId = created.spaceIds[0]!;
  await login(page, ADMIN, `/admin/spaces/${spaceId}?tab=items`);
  await page.getByRole('button', { name: `Nhân bản “${LINK.title}”` }).click();
  const dialog = page.getByRole('dialog', { name: 'Nhân bản mục' });
  await dialog.getByRole('button', { name: 'Nhân bản' }).click();
  await expect(
    dialog.getByText('Đường dẫn này đã có người dùng. Chọn đường dẫn khác.'),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Huỷ' }).click();
});

test('nhân bản không gian ở trang Không gian: mở không gian mới, riêng tư, nháp', async ({
  page,
}) => {
  await login(page, ADMIN, '/admin/spaces');
  await page.getByRole('button', { name: `Nhân bản không gian “${SPACE_TITLE}”` }).click();
  const dialog = page.getByRole('dialog', { name: 'Nhân bản không gian' });
  await expect(dialog.getByRole('textbox', { name: /Slug bản sao/ })).toHaveValue(
    `${SPACE_SLUG}-ban-sao`,
  );
  await dialog.getByRole('button', { name: 'Nhân bản' }).click();
  await expect(page.getByText(`Đã nhân bản không gian “${SPACE_TITLE} (bản sao)”.`)).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/spaces\/[0-9a-f-]{36}/);
  const newId = /\/admin\/spaces\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  created.spaceIds.push(newId);

  const admin = await token(ADMIN);
  const spaces = (await rest(
    `spaces?id=eq.${newId}&select=slug,visibility,status,items(slug,status)`,
    { method: 'GET' },
    admin,
  )) as { slug: string; visibility: string; status: string; items: { slug: string }[] }[];
  expect(spaces[0]).toMatchObject({
    slug: `${SPACE_SLUG}-ban-sao`,
    visibility: 'private',
    status: 'draft',
  });
  expect(spaces[0]!.items.map((i) => i.slug).sort()).toEqual([LINK.slug, `${LINK.slug}-ban-sao`]);
});

test('biên tập viên chỉ xem được không gian: không nhân bản được (forbidden)', async () => {
  const editor = await token(EDITOR);
  const space = await call(
    'rpc/duplicate_space',
    {
      method: 'POST',
      body: JSON.stringify({ p_space_id: created.spaceIds[0], p_slug: null, p_title: null }),
    },
    editor,
  );
  expect(space.ok).toBe(false);
  expect(space.body).toMatchObject({ message: 'forbidden' });
  const item = await call(
    'rpc/duplicate_item',
    {
      method: 'POST',
      body: JSON.stringify({
        p_item_id: created.itemId,
        p_target_space_id: 'b0000000-0000-4000-8000-000000000006',
        p_slug: null,
        p_title: null,
      }),
    },
    editor,
  );
  expect(item.ok).toBe(false);
  expect(item.body).toMatchObject({ message: 'forbidden' });
});

test('người cùng sửa: không nhân bản được cả không gian (022, chỉ chủ / admin), nút bị ẩn', async ({
  page,
}) => {
  const coeditor = await token(COEDITOR);
  const space = await call(
    'rpc/duplicate_space',
    {
      method: 'POST',
      body: JSON.stringify({ p_space_id: BIEN_TAP.id, p_slug: null, p_title: null }),
    },
    coeditor,
  );
  expect(space.ok).toBe(false);
  expect(space.body).toMatchObject({ message: 'forbidden' });

  await login(page, COEDITOR, '/admin/spaces');
  await expect(page.getByText(BIEN_TAP.title).first()).toBeVisible();
  await expect(
    page.getByRole('button', { name: `Nhân bản không gian “${BIEN_TAP.title}”` }),
  ).toHaveCount(0);
});
