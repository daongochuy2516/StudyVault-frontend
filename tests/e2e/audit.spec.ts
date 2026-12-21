import { expect, test, type Page } from '@playwright/test';

// P6-03 (W3, D-43): nhật ký thao tác do trigger ghi. Chạy trên Supabase local có seed và migration
// 017_audit (E2E_SUPABASE=1). Biên tập viên (seed editor@) tự tạo một không gian nháp + một mục
// link bằng REST, đổi tên, đặt mật khẩu; admin xoá hẳn ở cuối.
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
const MEMBER = 'member@studyvault.test';

const stamp = `${Date.now()}`;
const SPACE_TITLE = `Nhật ký E2E ${stamp}`;
const SPACE_SLUG = `e2e-audit-${stamp}`;
const LINK = { slug: 'link-nk', title: 'Liên kết nhật ký' };
const RENAMED = 'Liên kết đã đổi tên';
const SPACE_PASSWORD = 'mat-khau-nhat-ky';

const created: { spaceId: string | null; itemId: string | null } = { spaceId: null, itemId: null };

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
  bearer: string | null,
): Promise<{ ok: boolean; status: number; body: unknown }> {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY,
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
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
  const editor = await token(EDITOR);
  // Biên tập viên tạo không gian: id do server sinh (011), đọc lại qua return=representation.
  const rows = (await rest(
    'spaces?select=id',
    {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({ slug: SPACE_SLUG, title: SPACE_TITLE, visibility: 'public' }),
    },
    editor,
  )) as { id: string }[];
  created.spaceId = rows[0]!.id;
  created.itemId = (await rpc(
    'save_link_item',
    {
      p_space_id: created.spaceId,
      p_item_id: null,
      p_data: { ...LINK, status: 'draft', url: 'https://example.com/nhat-ky' },
    },
    editor,
  )) as string;
  await rest(
    `items?id=eq.${created.itemId}`,
    { method: 'PATCH', body: JSON.stringify({ title: RENAMED }) },
    editor,
  );
  await rpc(
    'set_space_password',
    { p_space_id: created.spaceId, p_password: SPACE_PASSWORD },
    editor,
  );
});

test.afterAll(async () => {
  if (!created.spaceId) return;
  const admin = await token(ADMIN);
  await rpc('trash_space', { p_space_id: created.spaceId }, admin).catch(() => null);
  await rpc('purge_space', { p_space_id: created.spaceId }, admin).catch(() => null);
});

test('trigger ghi đúng dòng; không có hash mật khẩu; thành viên / khách không đọc được', async () => {
  const editor = await token(EDITOR);
  const rows = (await rest(
    `audit_logs?space_id=eq.${created.spaceId}&select=action,entity,entity_label,diff&order=id.asc`,
    { method: 'GET' },
    editor,
  )) as { action: string; entity: string; entity_label: string | null; diff: unknown }[];
  const kinds = rows.map((r) => `${r.entity}:${r.action}`);
  expect(kinds).toContain('spaces:insert');
  expect(kinds).toContain('items:insert');
  expect(kinds).toContain('items:update');
  expect(kinds).toContain('space_secrets:password_change');
  const rename = rows.find((r) => r.entity === 'items' && r.action === 'update');
  expect(rename?.diff).toEqual({ old: { title: LINK.title }, new: { title: RENAMED } });
  const text = JSON.stringify(rows);
  expect(text).not.toContain('password_hash');
  expect(text).not.toContain(SPACE_PASSWORD);
  expect(text).not.toMatch(/\$2[aby]\$/);

  const member = await token(MEMBER);
  expect(await rest('audit_logs?select=id', { method: 'GET' }, member)).toEqual([]);
  const anon = await call('audit_logs?select=id', { method: 'GET' }, null);
  expect(anon.ok).toBe(false);

  const write = await call(
    'audit_logs',
    { method: 'POST', body: JSON.stringify({ action: 'insert', entity: 'x' }) },
    await token(ADMIN),
  );
  expect(write.ok).toBe(false);
});

test('admin: /admin/audit lọc theo không gian, mở chi tiết thấy trước / sau', async ({ page }) => {
  await login(page, ADMIN, `/admin/audit?space=${created.spaceId}`);
  const list = page.getByRole('list', { name: 'Các dòng nhật ký' });
  const row = list.getByRole('listitem').filter({ hasText: 'Sửa' }).filter({ hasText: RENAMED });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: /Xem chi tiết/ }).click();
  const panel = row.getByRole('region', { name: 'Chi tiết thay đổi' });
  await expect(panel.getByRole('rowheader', { name: 'title' })).toBeVisible();
  await expect(panel.getByText(LINK.title)).toBeVisible();
  await expect(list.getByText('Đổi mật khẩu')).toBeVisible();

  await row.getByRole('button', { name: /^Biên tập \(biên tập viên\)$/ }).click();
  await expect(page).toHaveURL(/actor=a0000000-0000-4000-8000-000000000004/);
  await expect(page.getByText('Người làm: Biên tập')).toBeVisible();
});

test('biên tập viên: tab Nhật ký của không gian mình, không có trang /admin/audit', async ({
  page,
}) => {
  await login(page, EDITOR, `/admin/spaces/${created.spaceId}`);
  await page.getByRole('tab', { name: 'Nhật ký' }).click();
  await expect(page).toHaveURL(/tab=audit/);
  const list = page.getByRole('list', { name: 'Các dòng nhật ký' });
  await expect(list.getByText(RENAMED).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nhật ký' })).toHaveCount(0);

  await page.goto('/admin/audit');
  await expect(page.getByRole('list', { name: 'Các dòng nhật ký' })).toHaveCount(0);
});
