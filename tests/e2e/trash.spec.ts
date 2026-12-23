import { expect, test, type Page } from '@playwright/test';

// P6-04 (W2, D-42): thùng rác 30 ngày. Chạy trên Supabase local có seed và migration 015_trash
// (E2E_SUPABASE=1). Spec tự tạo một không gian nháp + hai mục link bằng REST (admin), xoá hẳn ở cuối.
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
const SPACE_TITLE = `Thùng rác E2E ${stamp}`;
const SPACE_SLUG = `e2e-trash-${stamp}`;
const LINK_A = { slug: 'link-a', title: 'Liên kết A' };
const LINK_B = { slug: 'link-b', title: 'Liên kết B' };

const created: { spaceId: string | null; itemA: string | null; itemB: string | null } = {
  spaceId: null,
  itemA: null,
  itemB: null,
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

async function addLink(admin: string, item: { slug: string; title: string }) {
  return (await rpc(
    'save_link_item',
    {
      p_space_id: created.spaceId,
      p_item_id: null,
      p_data: { ...item, status: 'published', url: `https://example.com/${item.slug}` },
    },
    admin,
  )) as string;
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
  created.spaceId = rows[0]!.id;
  created.itemA = await addLink(admin, LINK_A);
  created.itemB = await addLink(admin, LINK_B);
});

test.afterAll(async () => {
  if (!created.spaceId) return;
  const admin = await token(ADMIN);
  await rpc('trash_space', { p_space_id: created.spaceId }, admin).catch(() => null);
  await rpc('purge_space', { p_space_id: created.spaceId }, admin).catch(() => null);
});

test('xoá mục = vào thùng rác, Hoàn tác đưa lại ngay', async ({ page }) => {
  await login(page, ADMIN, `/admin/spaces/${created.spaceId}?tab=items`);
  const list = page.getByRole('list', { name: 'Các mục trong không gian' });
  await expect(list.getByText(LINK_A.title)).toBeVisible();

  await page.getByRole('button', { name: `Chuyển “${LINK_A.title}” vào thùng rác` }).click();
  const bar = page.getByRole('region', { name: 'Hoàn tác xoá' });
  await expect(bar.getByText(`Đã chuyển “${LINK_A.title}” vào thùng rác.`)).toBeVisible();
  await expect(list.getByText(LINK_A.title)).toHaveCount(0);

  await bar.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(page.getByText(`Đã hoàn tác: “${LINK_A.title}” quay lại không gian.`)).toBeVisible();
  await expect(list.getByText(LINK_A.title)).toBeVisible();
});

test('khôi phục ở /admin/trash với slug mới', async ({ page }) => {
  await login(page, ADMIN, `/admin/spaces/${created.spaceId}?tab=items`);
  await page.getByRole('button', { name: `Chuyển “${LINK_A.title}” vào thùng rác` }).click();
  await expect(page.getByRole('region', { name: 'Hoàn tác xoá' })).toBeVisible();

  // Dưới 1024px menu quản trị nằm trong hộp mở từ thanh trên (D-62).
  const openMenu = page.getByRole('button', { name: 'Mở menu quản trị' });
  if (await openMenu.isVisible()) await openMenu.click();
  await page.getByRole('link', { name: 'Thùng rác' }).click();
  await expect(page).toHaveURL(/\/admin\/trash$/);
  const trash = page.getByRole('list', { name: 'Mục trong thùng rác' });
  const row = trash.getByRole('listitem').filter({ hasText: LINK_A.title });
  await expect(row.getByText(`Trong ${SPACE_TITLE}`)).toBeVisible();
  await expect(row.getByText(/Tự xoá vĩnh viễn ngày/)).toBeVisible();

  await row.getByRole('button', { name: new RegExp(`^Khôi phục\\s*“${LINK_A.title}”$`) }).click();
  const dialog = page.getByRole('dialog');
  const slug = dialog.getByRole('textbox', { name: /Slug khi khôi phục/ });
  await expect(slug).toHaveValue(LINK_A.slug);
  await slug.fill('link-a-moi');
  await dialog.getByRole('button', { name: 'Khôi phục' }).click();
  await expect(page.getByText(`Đã khôi phục “${LINK_A.title}”.`)).toBeVisible();
  await expect(trash.getByText(LINK_A.title)).toHaveCount(0);

  const admin = await token(ADMIN);
  const items = (await rest(
    `items?id=eq.${created.itemA}&select=slug,deleted_at`,
    { method: 'GET' },
    admin,
  )) as { slug: string; deleted_at: string | null }[];
  expect(items).toEqual([{ slug: 'link-a-moi', deleted_at: null }]);
});

test('mục trong thùng rác không sửa được (in_trash), slug vẫn giữ chỗ', async () => {
  const admin = await token(ADMIN);
  await rpc('trash_item', { p_item_id: created.itemB }, admin);
  const save = await call(
    'rpc/save_link_item',
    {
      method: 'POST',
      body: JSON.stringify({
        p_space_id: created.spaceId,
        p_item_id: created.itemB,
        p_data: { ...LINK_B, url: 'https://example.com/khac' },
      }),
    },
    admin,
  );
  expect(save.ok).toBe(false);
  expect(save.body).toMatchObject({ code: 'P0001', message: 'in_trash' });

  const dup = await call(
    'rpc/save_link_item',
    {
      method: 'POST',
      body: JSON.stringify({
        p_space_id: created.spaceId,
        p_item_id: null,
        p_data: { slug: LINK_B.slug, title: 'Trùng', url: 'https://example.com/trung' },
      }),
    },
    admin,
  );
  expect(dup.body).toMatchObject({ code: 'P0001', message: 'slug_taken', details: 'in_trash' });
});

test('xoá vĩnh viễn phải gõ lại slug', async ({ page }) => {
  await login(page, ADMIN, '/admin/trash');
  const trash = page.getByRole('list', { name: 'Mục trong thùng rác' });
  await trash
    .getByRole('listitem')
    .filter({ hasText: LINK_B.title })
    .getByRole('button', { name: `Xoá vĩnh viễn “${LINK_B.title}”` })
    .click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Xoá vĩnh viễn' });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('textbox').fill(LINK_B.slug);
  await confirm.click();
  await expect(page.getByText(`Đã xoá vĩnh viễn “${LINK_B.title}”.`)).toBeVisible();
  await expect(trash.getByText(LINK_B.title)).toHaveCount(0);

  const admin = await token(ADMIN);
  expect(await rest(`items?id=eq.${created.itemB}&select=id`, { method: 'GET' }, admin)).toEqual(
    [],
  );
});

test('chuyển không gian vào thùng rác ở tab Xoá rồi khôi phục', async ({ page }) => {
  await login(page, ADMIN, `/admin/spaces/${created.spaceId}?tab=danger`);
  await page.getByRole('button', { name: 'Chuyển vào thùng rác' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(new RegExp(`Slug ${SPACE_SLUG} vẫn được giữ`))).toBeVisible();
  await dialog.getByRole('button', { name: 'Chuyển vào thùng rác' }).click();
  await expect(page).toHaveURL(/\/admin\/spaces$/);
  await expect(
    page.getByText(new RegExp(`Đã chuyển “${SPACE_TITLE}” vào thùng rác`)),
  ).toBeVisible();

  await expect(page.getByRole('link', { name: new RegExp(SPACE_TITLE) })).toHaveCount(0);

  await page.goto('/admin/trash?view=spaces');
  const list = page.getByRole('list', { name: 'Không gian trong thùng rác' });
  const row = list.getByRole('listitem').filter({ hasText: SPACE_TITLE });
  await row.getByRole('button', { name: new RegExp(`^Khôi phục\\s*“${SPACE_TITLE}”$`) }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Khôi phục' }).click();
  await expect(page.getByText(`Đã khôi phục “${SPACE_TITLE}”.`)).toBeVisible();
  await expect(list.getByText(SPACE_TITLE)).toHaveCount(0);
});
