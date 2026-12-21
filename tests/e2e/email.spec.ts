import { expect, test, type Page } from '@playwright/test';

// P6-06 (W14, D-48): mời qua email, đặt mật khẩu ở /welcome, quên mật khẩu → /reset-password.
// Link (thư hoặc "tự gửi") về /auth/confirm?token_hash=…&type=…; app chỉ gọi verifyOtp khi bấm nút
// xác nhận (10 §4b, D-58).
// Chạy trên Supabase local có seed + Edge Function admin-users bản mới (E2E_SUPABASE=1). Thư của
// GoTrue rơi vào mailpit (local_smtp, cổng 54324; CI không còn -x mailpit). Mailpit không với tới
// được thì các ca cần đọc thư tự bỏ qua. Ca cần giao diện sau cờ VITE_EMAIL_AUTH_ENABLED (link
// "Quên mật khẩu?", nút "Mời qua email") tự bỏ qua khi bản build tắt cờ.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');
// Trang /auth/confirm chỉ dùng link khi bản build bật cờ email (tắt thì báo "chưa bật"). Bản build
// tắt cờ thì các ca mở link tự bỏ qua; CI build bật cờ.
const EMAIL_LINKS = ['true', '1', 'yes', 'on'].includes(
  (process.env.VITE_EMAIL_AUTH_ENABLED ?? '').trim().toLowerCase(),
);
const LINKS_OFF = 'Bản build tắt VITE_EMAIL_AUTH_ENABLED: /auth/confirm không dùng link';
const APP = 'http://localhost:4173';

const API = (
  process.env.E2E_SUPABASE_URL ??
  process.env.VITE_SUPABASE_URL ??
  'http://localhost:54321'
).replace(/\/$/, '');
const KEY =
  process.env.E2E_SUPABASE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const MAILPIT = (process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:54324').replace(/\/$/, '');
const PASSWORD = 'Matkhau123!';
const NEW_PASSWORD = 'MatkhauMoi456!';
const ADMIN = 'admin@studyvault.test';

const created: string[] = [];

async function token(email: string, password = PASSWORD): Promise<string> {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`token ${email}: ${res.status} ${await res.text()}`);
  const { access_token } = (await res.json()) as { access_token: string };
  return access_token;
}

/** Thân trả về của admin-users (đọc lỏng trong test; app thật đi qua zod ở src/api/adminUsers.ts). */
interface FnResult {
  id?: string;
  error?: string;
  delivery?: 'email' | 'link';
  link?: string;
  smtp?: boolean;
  users?: Array<{ id: string; email: string | null }>;
}

async function adminUsers(
  body: Record<string, unknown>,
  origin = 'http://localhost:4173',
): Promise<{ status: number; json: FnResult }> {
  const res = await fetch(`${API}/functions/v1/admin-users`, {
    method: 'POST',
    headers: {
      apikey: KEY,
      authorization: `Bearer ${await token(ADMIN)}`,
      'content-type': 'application/json',
      // Origin của bản build e2e: liên kết "tự gửi" về /welcome theo origin được phép.
      origin,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, json: (text ? JSON.parse(text) : {}) as FnResult };
}

async function capabilities(): Promise<{ smtp: boolean } | null> {
  const r = await adminUsers({ action: 'capabilities' });
  return r.status === 200 ? { smtp: r.json.smtp === true } : null;
}

async function mailpitUp(): Promise<boolean> {
  try {
    const res = await fetch(`${MAILPIT}/api/v1/messages?limit=1`);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Liên kết về /auth/confirm trong thư mới nhất gửi tới `to` (đợi tối đa ~20 giây). GoTrue local
 * dùng mẫu thư mặc định ({{ .ConfirmationURL }} = …/auth/v1/verify?token=<token_hash>&type=…), nên
 * đổi sang đúng link mà mẫu của StudyVault (public/email-templates) dựng: cùng token_hash, cùng
 * type, email = người nhận, về origin của redirect_to. Mẫu của StudyVault đã cài thì dùng thẳng
 * link /auth/confirm.
 */
async function linkFromMail(to: string): Promise<{ link: string; redirectTo: string | null }> {
  const query = encodeURIComponent(`to:"${to}"`);
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${query}&limit=1`);
    if (res.ok) {
      const { messages } = (await res.json()) as { messages: Array<{ ID: string }> };
      if (messages.length > 0) {
        const msg = (await (
          await fetch(`${MAILPIT}/api/v1/message/${messages[0]!.ID}`)
        ).json()) as {
          HTML: string;
          Text: string;
        };
        const app = /href="([^"]*\/auth\/confirm\?[^"]*)"/.exec(msg.HTML);
        if (app) return { link: app[1]!.replace(/&amp;/g, '&'), redirectTo: null };
        const m = /href="([^"]*\/auth\/v1\/verify[^"]*)"/.exec(msg.HTML);
        const raw = m
          ? m[1]!.replace(/&amp;/g, '&')
          : /(https?:\/\/\S*\/auth\/v1\/verify\S*)/.exec(msg.Text)?.[1];
        if (!raw) throw new Error(`thư tới ${to} không có liên kết`);
        const verify = new URL(raw);
        const redirectTo = verify.searchParams.get('redirect_to');
        const base = redirectTo ? new URL(redirectTo).origin : APP;
        const params = new URLSearchParams({
          token_hash: verify.searchParams.get('token') ?? '',
          type: verify.searchParams.get('type') ?? '',
          email: to,
        });
        return { link: `${base}/auth/confirm?${params.toString()}`, redirectTo };
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`không thấy thư tới ${to} trong mailpit`);
}

/** Mở link trong thư: token rời thanh địa chỉ ngay, chưa đăng nhập gì cho tới khi bấm nút. */
async function openLink(page: Page, link: string, button: string) {
  const url = new URL(link);
  expect(url.pathname).toBe('/auth/confirm');
  const target = url.searchParams.get('email');
  expect(target).toBeTruthy();
  await page.goto(link);
  await expect(page).toHaveURL(/\/auth\/confirm$/);
  expect(page.url()).not.toContain('token_hash');
  // Email đích hiện rõ trước khi bấm (10 §4b).
  await expect(page.getByText(target!, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: button }).click();
}

async function setPassword(page: Page, submit: string) {
  await page.getByLabel(/^Mật khẩu mới/).fill(NEW_PASSWORD);
  await page.getByLabel(/^Nhập lại mật khẩu/).fill(NEW_PASSWORD);
  await page.getByRole('button', { name: submit }).click();
}

function uniqueEmail(tag: string, project: string) {
  return `e2e-${tag}-${project}-${Date.now()}@studyvault.test`;
}

test.afterAll(async () => {
  for (const id of created.splice(0)) await adminUsers({ action: 'delete', id });
});

test.beforeEach(async () => {
  const caps = await capabilities();
  // CI dựng Edge Function từ chính repo này: admin-users hỏng / thiếu action thì phải đỏ, không
  // được lặng lẽ bỏ qua. Ngoài CI (stack thử chưa deploy bản mới) thì bỏ qua.
  if (caps === null && process.env.CI) throw new Error('admin-users: action capabilities lỗi');
  test.skip(caps === null, 'admin-users chưa có action capabilities (bản cũ)');
});

test('mời bằng liên kết: mở link → /welcome bắt đặt mật khẩu → đăng nhập bằng mật khẩu mới', async ({
  page,
}, info) => {
  test.skip(!EMAIL_LINKS, LINKS_OFF);
  const email = uniqueEmail('invite-link', info.project.name);
  const r = await adminUsers({
    action: 'invite',
    email,
    display_name: 'Người được mời',
    role: 'member',
    delivery: 'link',
  });
  expect(r.status).toBe(200);
  created.push(r.json.id!);
  expect(r.json.delivery).toBe('link');
  const link = r.json.link!;

  await openLink(page, link, 'Tiếp tục đặt mật khẩu');
  await expect(page).toHaveURL(/\/welcome/);
  await expect(page.getByRole('heading', { name: 'Chào mừng đến StudyVault' })).toBeVisible();
  await expect(page.getByText('Xin chào Người được mời!')).toBeVisible();
  await setPassword(page, 'Đặt mật khẩu và bắt đầu');
  await expect(page.getByText('Đã đặt mật khẩu. Chào mừng bạn!')).toBeVisible();
  await expect(page).toHaveURL('/');
  expect(await token(email, NEW_PASSWORD)).toBeTruthy();

  // Đặt xong mật khẩu thì hết bị giữ ở /welcome.
  await page.goto('/help');
  await expect(page).toHaveURL(/\/help$/);

  // Link chỉ dùng một lần: mở lại thì phải chọn đăng xuất (đang đăng nhập), rồi báo hết hạn / đã
  // dùng, không hiện form.
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Bạn đang đăng nhập' })).toBeVisible();
  await page.getByRole('button', { name: 'Đăng xuất và tiếp tục' }).click();
  await expect(page.getByRole('heading', { name: 'Liên kết không dùng được' })).toBeVisible();
  await expect(page.getByText(/Liên kết đã hết hạn hoặc đã được dùng/)).toBeVisible();
  await expect(page.getByLabel(/^Mật khẩu mới/)).toHaveCount(0);
});

test('mời qua email (mailpit): thư có liên kết về /welcome', async ({ page }, info) => {
  test.skip(!EMAIL_LINKS, LINKS_OFF);
  const caps = await capabilities();
  test.skip(!caps?.smtp, 'Edge Function chưa có SMTP_CONFIGURED=true');
  test.skip(!(await mailpitUp()), `Không với tới mailpit ở ${MAILPIT}`);
  const email = uniqueEmail('invite-mail', info.project.name);
  // Admin mời từ `npm run dev` (Origin :5173): thư vẫn phải trỏ về STUDYVAULT_SITE_URL (:4173 ở
  // local), không theo Origin của người gọi.
  const r = await adminUsers(
    { action: 'invite', email, display_name: 'Mời qua thư', role: 'member', delivery: 'email' },
    'http://localhost:5173',
  );
  expect(r.status).toBe(200);
  created.push(r.json.id!);
  expect(r.json.delivery).toBe('email');

  const mail = await linkFromMail(email);
  if (mail.redirectTo) expect(mail.redirectTo).toBe('http://localhost:4173/welcome');
  expect(new URL(mail.link).origin).toBe('http://localhost:4173');
  await openLink(page, mail.link, 'Tiếp tục đặt mật khẩu');
  await expect(page).toHaveURL(/\/welcome/);
  await setPassword(page, 'Đặt mật khẩu và bắt đầu');
  await expect(page).toHaveURL('/');
  expect(await token(email, NEW_PASSWORD)).toBeTruthy();
});

test('invite: chặn mời làm admin, email trùng báo email_exists', async ({ page: _page }, info) => {
  const email = uniqueEmail('invite-guard', info.project.name);
  const admin = await adminUsers({
    action: 'invite',
    email,
    display_name: 'Không được',
    role: 'admin',
    delivery: 'link',
  });
  expect(admin.status).toBe(400);
  expect(admin.json.error).toBe('invalid_role');
  const dup = await adminUsers({
    action: 'invite',
    email: 'member@studyvault.test',
    display_name: 'Trùng',
    role: 'member',
    delivery: 'link',
  });
  expect(dup.status).toBe(409);
  expect(dup.json.error).toBe('email_exists');
});

test('send-link: chỉ cho người còn chờ kích hoạt, không cho tài khoản đang dùng / admin', async ({
  page: _page,
}, info) => {
  for (const target of ['member@studyvault.test', ADMIN]) {
    const r = await adminUsers({ action: 'send-link', email: target, delivery: 'link' });
    expect(r.status, target).toBe(409);
    expect(r.json.error).toBe('not_pending');
    expect(r.json.link).toBeUndefined();
  }
  const missing = await adminUsers({
    action: 'send-link',
    email: uniqueEmail('missing', info.project.name),
    delivery: 'link',
  });
  expect(missing.status).toBe(404);
  expect(missing.json.error).toBe('user_not_found');

  const email = uniqueEmail('pending', info.project.name);
  const r = await adminUsers({
    action: 'invite',
    email,
    display_name: 'Chờ kích hoạt',
    role: 'member',
    delivery: 'link',
  });
  expect(r.status).toBe(200);
  created.push(r.json.id!);
  const again = await adminUsers({ action: 'send-link', email, delivery: 'link' });
  expect(again.status).toBe(200);
  const againLink = new URL(again.json.link!);
  expect(againLink.origin + againLink.pathname).toBe('http://localhost:4173/auth/confirm');
  expect(againLink.searchParams.get('type')).toBe('recovery');
  expect(againLink.searchParams.get('token_hash')).toMatch(/^[A-Za-z0-9_-]{6,}$/);
  expect(againLink.searchParams.get('email')).toBe(email);
});

test('người được mời chưa đặt mật khẩu: rời /welcome cũng bị đưa về lại', async ({
  page,
}, info) => {
  test.skip(!EMAIL_LINKS, LINKS_OFF);
  const email = uniqueEmail('invite-guard-ui', info.project.name);
  const r = await adminUsers({
    action: 'invite',
    email,
    display_name: 'Chưa đặt mật khẩu',
    role: 'member',
    delivery: 'link',
  });
  expect(r.status).toBe(200);
  created.push(r.json.id!);
  await openLink(page, r.json.link!, 'Tiếp tục đặt mật khẩu');
  await expect(page).toHaveURL(/\/welcome/);
  await expect(page.getByRole('heading', { name: 'Chào mừng đến StudyVault' })).toBeVisible();

  await page.goto('/help');
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByLabel(/^Mật khẩu mới/)).toBeVisible();
});

test('quên mật khẩu (giao diện sau cờ): thư → /reset-password → đăng nhập bằng mật khẩu mới', async ({
  page,
}, info) => {
  test.skip(!(await mailpitUp()), `Không với tới mailpit ở ${MAILPIT}`);
  await page.goto('/login');
  // Trang tải lười: đợi form hiện rồi mới đếm link, không thì đếm ra 0 và bỏ qua oan.
  await expect(page.getByLabel('Email')).toBeVisible();
  const forgot = page.getByRole('link', { name: 'Quên mật khẩu?' });
  test.skip((await forgot.count()) === 0, 'Bản build tắt VITE_EMAIL_AUTH_ENABLED');

  const email = uniqueEmail('forgot', info.project.name);
  const r = await adminUsers({
    action: 'create',
    email,
    password: PASSWORD,
    display_name: 'Quên mật khẩu',
    role: 'member',
  });
  expect(r.status).toBe(200);
  created.push(r.json.id!);

  await page.getByLabel('Email').fill(email);
  await forgot.click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByLabel('Email')).toHaveValue(email);
  await page.getByRole('button', { name: 'Gửi liên kết' }).click();
  await expect(page.getByRole('heading', { name: 'Kiểm tra hộp thư' })).toBeVisible();

  await openLink(page, (await linkFromMail(email)).link, 'Tiếp tục đặt mật khẩu');
  await expect(page).toHaveURL(/\/reset-password/);
  await expect(page.getByRole('heading', { name: 'Đặt mật khẩu mới' })).toBeVisible();
  await setPassword(page, 'Lưu mật khẩu');
  await expect(page.getByText('Đã đổi mật khẩu. Bạn đang đăng nhập.')).toBeVisible();
  expect(await token(email, NEW_PASSWORD)).toBeTruthy();
});

test('admin mời qua hộp thoại (giao diện sau cờ), lấy liên kết để tự gửi', async ({
  page,
}, info) => {
  await page.goto('/login?next=%2Fadmin%2Fusers');
  await page.getByLabel('Email').fill(ADMIN);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users$/);
  // Đợi trang Người dùng (tải lười) hiện xong rồi mới đếm nút.
  await expect(page.getByRole('button', { name: 'Thêm người dùng' })).toBeVisible();
  const open = page.getByRole('button', { name: 'Mời qua email' });
  test.skip((await open.count()) === 0, 'Bản build tắt VITE_EMAIL_AUTH_ENABLED');

  const email = uniqueEmail('invite-ui', info.project.name);
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Mời qua email' });
  await dialog.getByLabel(/^Email người được mời/).fill(email);
  await dialog.getByLabel(/^Tên hiển thị/).fill('Mời từ giao diện');
  await dialog.getByRole('radio', { name: /Lấy liên kết/ }).click();
  await dialog.getByRole('button', { name: 'Gửi lời mời' }).click();
  const done = page.getByRole('dialog', { name: 'Liên kết đặt mật khẩu' });
  await expect(done).toBeVisible();
  await expect(done.getByText(/\/auth\/confirm\?token_hash=/)).toBeVisible();

  const list = await adminUsers({ action: 'list' });
  const user = list.json.users?.find((u) => u.email === email);
  expect(user).toBeTruthy();
  created.push(user!.id);
});

test('link không còn hiệu lực ở /auth/confirm: chỉ báo sau khi bấm, không có form', async ({
  page,
}) => {
  test.skip(!EMAIL_LINKS, LINKS_OFF);
  await page.goto(
    `/auth/confirm?token_hash=${'0'.repeat(56)}&type=recovery&email=khong-co%40studyvault.test`,
  );
  await expect(page).toHaveURL(/\/auth\/confirm$/);
  await page.getByRole('button', { name: 'Tiếp tục đặt mật khẩu' }).click();
  await expect(page.getByRole('heading', { name: 'Liên kết không dùng được' })).toBeVisible();
  await expect(page.getByText(/Liên kết đã hết hạn hoặc đã được dùng/)).toBeVisible();
  await expect(page.getByLabel(/^Mật khẩu mới/)).toHaveCount(0);
});

test('email trên link khác tài khoản của token (link do người khác gửi): đăng xuất ngay', async ({
  page,
}, info) => {
  test.skip(!EMAIL_LINKS, LINKS_OFF);
  const email = uniqueEmail('mismatch', info.project.name);
  const r = await adminUsers({
    action: 'invite',
    email,
    display_name: 'Kẻ gửi link',
    role: 'member',
    delivery: 'link',
  });
  expect(r.status).toBe(200);
  created.push(r.json.id!);
  // Kẻ gửi giữ token của tài khoản mình nhưng ghi email của nạn nhân lên link.
  const forged = new URL(r.json.link!);
  forged.searchParams.set('email', 'member@studyvault.test');
  await openLink(page, forged.toString(), 'Tiếp tục đặt mật khẩu');
  await expect(page.getByRole('alert')).toHaveText(/không thuộc về email ghi trên nó/);
  await expect(page).toHaveURL(/\/auth\/confirm$/);
  await expect(page.getByLabel(/^Mật khẩu mới/)).toHaveCount(0);
  // Đã đăng xuất: tài khoản được mời (sv_welcome) mà còn phiên thì /help bị đưa về /welcome.
  await page.goto('/help');
  await expect(page).toHaveURL(/\/help$/);
});

test('link kiểu cũ #access_token không đăng nhập ai (detectSessionInUrl tắt)', async ({ page }) => {
  await page.goto('/reset-password#access_token=a.b.c&refresh_token=r&type=recovery');
  await expect(page.getByRole('heading', { name: 'Liên kết không dùng được' })).toBeVisible();
  await expect(page.getByLabel(/^Mật khẩu mới/)).toHaveCount(0);
});
