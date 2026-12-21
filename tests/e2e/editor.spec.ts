import { expect, test, type Page } from '@playwright/test';
import { purgeSpace } from './support/trash';

// P6-01 / P6-02 (W1): vai trò editor, không gian "Được mời" (restricted) và thành viên không gian.
// Chạy trên Supabase local có seed, migration 011_editor_members và Edge Function admin-users
// (E2E_SUPABASE=1). Spec tự tạo ba tài khoản (editor chủ, editor cùng sửa, thành viên được mời)
// bằng admin-users rồi xoá ở cuối; không gian editor tạo cũng bị xoá (xoá không gian là xoá mục).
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
const MEMBER = 'member@studyvault.test';
/** Không gian nháp của seed (admin sở hữu): editor không được thấy. */
const SEED_DRAFT_TITLE = 'Bản nháp chưa xuất bản';

const stamp = `${Date.now()}`;
const OWNER = { email: `e2e-editor-${stamp}@studyvault.test`, name: 'Biên tập E2E' };
const CO = { email: `e2e-coeditor-${stamp}@studyvault.test`, name: 'Cùng sửa E2E' };
const VIEWER = { email: `e2e-viewer-${stamp}@studyvault.test`, name: 'Được mời E2E' };
const SPACE_TITLE = `Không gian editor ${stamp}`;
const SPACE_SLUG = `e2e-editor-${stamp}`;
const QUIZ_SLUG = 'quiz-editor';

const created: { users: string[]; spaceId: string | null; quizId: string | null } = {
  users: [],
  spaceId: null,
  quizId: null,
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

async function adminUsers(body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${API}/functions/v1/admin-users`, {
    method: 'POST',
    headers: {
      apikey: KEY,
      authorization: `Bearer ${await token(ADMIN)}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`admin-users ${String(body.action)}: ${res.status} ${text}`);
  return JSON.parse(text) as unknown;
}

async function createAccount(email: string, name: string, role: 'editor' | 'member') {
  const { id } = (await adminUsers({
    action: 'create',
    email,
    password: PASSWORD,
    display_name: name,
    role,
  })) as { id: string };
  created.users.push(id);
}

async function login(page: Page, email: string, next = '/') {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${next.replace(/[/?]/g, '\\$&')}$`));
}

const QUIZ_PAYLOAD = {
  title: null,
  language: 'vi',
  sections: [
    {
      key: 'a',
      title: 'Phần A',
      description: null,
      questions: [
        {
          number: 1,
          type: 'single',
          stem_md: 'Một cộng một bằng mấy?',
          options: [
            { id: 'a', md: 'Một' },
            { id: 'b', md: 'Hai' },
          ],
          answer: 'b',
          explanation_md: null,
          lock_options: false,
          tags: [],
          difficulty: null,
          source_ref: null,
          flags: [],
        },
      ],
    },
  ],
};

test.beforeAll(async () => {
  // Lần gọi đầu, edge-runtime còn tải npm:@supabase/supabase-js (cold start).
  test.setTimeout(60_000);
  await createAccount(OWNER.email, OWNER.name, 'editor');
  await createAccount(CO.email, CO.name, 'editor');
  await createAccount(VIEWER.email, VIEWER.name, 'member');
});

test.afterAll(async () => {
  try {
    // 022_lockdown: không xoá thẳng bảng spaces được; trash_space → purge_space (kèm mục).
    if (created.spaceId) {
      await purgeSpace({ api: API, key: KEY, bearer: await token(ADMIN) }, created.spaceId);
    }
  } finally {
    for (const id of created.users) {
      await adminUsers({ action: 'delete', id }).catch(() => null);
    }
  }
});

test('editor tạo không gian (INSERT…RETURNING) và sửa quiz trong đó', async ({ page }) => {
  await login(page, OWNER.email);
  await page.goto('/admin/spaces/new');
  await page.getByLabel('Tiêu đề').fill(SPACE_TITLE);
  await page.getByLabel('Đường dẫn').fill(SPACE_SLUG);
  await page.getByRole('button', { name: 'Tạo không gian' }).click();
  await expect(
    page.getByText('Đã tạo không gian. Không gian đang ở trạng thái nháp.'),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/spaces\/[0-9a-f-]{36}$/);
  created.spaceId = /\/admin\/spaces\/([0-9a-f-]{36})$/.exec(page.url())![1]!;

  // owner_id do trigger đặt về chính editor, không phụ thuộc giá trị client gửi.
  const editor = await token(OWNER.email);
  const rows = (await rest(
    `spaces?id=eq.${created.spaceId}&select=owner_id,status`,
    { method: 'GET' },
    editor,
  )) as { owner_id: string; status: string }[];
  expect(rows).toHaveLength(1);
  expect(rows[0]!.owner_id).toBe(created.users[0]);
  expect(rows[0]!.status).toBe('draft');

  // Quiz trong không gian của mình: tạo + nhập bằng quyền editor (RLS + import_quiz).
  const items = (await rest(
    'items',
    {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({
        space_id: created.spaceId,
        type: 'quiz',
        slug: QUIZ_SLUG,
        title: 'Quiz của editor',
      }),
    },
    editor,
  )) as { id: string }[];
  created.quizId = items[0]!.id;
  await rest(
    'rpc/import_quiz',
    {
      method: 'POST',
      body: JSON.stringify({
        p_item_id: created.quizId,
        p_payload: QUIZ_PAYLOAD,
        p_mode: 'replace_all',
      }),
    },
    editor,
  );

  await page.goto(`/admin/spaces/${created.spaceId}/quiz/${created.quizId}?tab=settings`);
  const time = page.getByLabel('Thời gian mặc định (phút)');
  await time.fill('25');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByText('Đã lưu.')).toBeVisible();
});

test('editor không thấy nháp của người khác và không vào được trang chỉ dành cho admin', async ({
  page,
}) => {
  await login(page, OWNER.email);
  // /admin của editor chuyển thẳng tới danh sách không gian.
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/spaces$/);
  await expect(page.getByText(SPACE_TITLE).first()).toBeVisible();
  await expect(page.getByText(SEED_DRAFT_TITLE)).toHaveCount(0);

  for (const path of ['/admin/users', '/admin/invites', '/admin/settings']) {
    await page.goto(path);
    // 404 nằm trong khung /admin (đã có h1 "Quản trị") nên tìm theo tên.
    await expect(page.getByRole('heading', { name: 'Không tìm thấy trang' })).toBeVisible();
  }
});

test('chủ không gian mời người cùng sửa; người cùng sửa thấy phần truy cập bị khoá', async ({
  page,
}) => {
  expect(created.spaceId).not.toBeNull();
  await login(page, OWNER.email, `/admin/spaces/${created.spaceId}?tab=members`);
  await page.getByLabel('Email tài khoản').fill(CO.email);
  // Select là combobox tự dựng (không phải <select>): mở danh sách rồi chọn mục.
  await page.getByRole('combobox', { name: 'Vai trò', exact: true }).click();
  await page.getByRole('option', { name: /^Cùng sửa/ }).click();
  await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  await expect(page.getByText(`Đã thêm ${CO.email}.`)).toBeVisible();

  // Chủ không gian đặt mức "Được mời" rồi xuất bản (người cùng sửa không làm được hai việc này).
  const owner = await token(OWNER.email);
  await rest(
    `spaces?id=eq.${created.spaceId}`,
    { method: 'PATCH', body: JSON.stringify({ visibility: 'restricted' }) },
    owner,
  );
  await rest(
    'rpc/publish_space',
    { method: 'POST', body: JSON.stringify({ p_space_id: created.spaceId, p_publish: true }) },
    owner,
  );

  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await login(page, CO.email, `/admin/spaces/${created.spaceId}?tab=access`);
  await expect(
    page.getByText('Chỉ chủ không gian hoặc admin đổi được mức truy cập', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Được mời/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Lưu thay đổi' })).toHaveCount(0);

  // Người cùng sửa vẫn sửa được quiz.
  await page.goto(`/admin/spaces/${created.spaceId}/quiz/${created.quizId}?tab=settings`);
  await page.getByLabel('Thời gian mặc định (phút)').fill('30');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByText('Đã lưu.')).toBeVisible();
});

test('không gian "Được mời": người ngoài thấy not_invited, người được mời mở được', async ({
  page,
}) => {
  expect(created.spaceId).not.toBeNull();
  // Thành viên seed không được mời.
  await login(page, MEMBER, `/s/${SPACE_SLUG}`);
  await expect(page.getByText('Bạn chưa được mời vào không gian này')).toBeVisible();
  await expect(page.getByText('Quiz của editor')).toHaveCount(0);

  // Chủ không gian mời VIEWER (vai trò mặc định "Được xem") qua RPC.
  const owner = await token(OWNER.email);
  const added = (await rest(
    'rpc/add_space_member',
    {
      method: 'POST',
      body: JSON.stringify({ p_space_id: created.spaceId, p_email: VIEWER.email }),
    },
    owner,
  )) as { status: string };
  expect(added.status).toBe('added');

  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await login(page, VIEWER.email, `/s/${SPACE_SLUG}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(SPACE_TITLE);
});
