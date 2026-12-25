import { expect, test, type Page } from '@playwright/test';

// P1-44: chạy trên Supabase local dựng từ migrations/ + seed.sql (xem supabase/seed.sql).
// Không có Supabase (VITE_SUPABASE_URL trống) thì bỏ qua, để smoke.spec vẫn chạy được.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const PASSWORD = 'Matkhau123!';

async function login(page: Page, email: string, next = '/') {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}

test('khách mở không gian công khai và thấy mục', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('link', { name: /Triết học Mác – Lênin/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/s\/triet-hoc$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Triết học Mác – Lênin');
  await expect(page.getByText('Giáo trình chính thức')).toBeVisible();
  // Không gian riêng tư và bản nháp không lộ ra trang chủ.
  await page.goto('/');
  await expect(page.getByText('Ghi chú riêng')).toHaveCount(0);
  await expect(page.getByText('Bản nháp chưa xuất bản')).toHaveCount(0);
});

test('trang không gian: màn rộng ghim tiêu đề và thẻ giới thiệu, chỉ danh sách mục cuộn', async ({
  page,
}, info) => {
  const wide = info.project.name === 'desktop';
  // Khung thấp để hai mục của seed cũng đủ dài mà cuộn.
  await page.setViewportSize({ width: wide ? 1280 : 375, height: 300 });
  await page.goto('/s/triet-hoc');
  const title = page.getByRole('heading', { level: 1 });
  const about = page.getByText('câu hỏi trắc nghiệm và tài liệu tham khảo');
  const list = page.getByRole('heading', { level: 2, name: 'Tài liệu' });
  await expect(list).toBeVisible();
  await expect(about).toBeVisible();
  const tops = async () =>
    Promise.all([title, about, list].map(async (l) => Math.round((await l.boundingBox())!.y)));
  const before = await tops();
  await page.evaluate(() => window.scrollTo(0, 40));
  await expect.poll(async () => (await tops())[2]).toBe(before[2]! - 40);
  const after = await tops();
  const moved = wide ? 0 : 40;
  expect(after.slice(0, 2)).toEqual([before[0]! - moved, before[1]! - moved]);
});

test('đăng ký bằng link mời', async ({ page }, info) => {
  const email = `e2e-${info.project.name}-${info.retry}-${Date.now()}@studyvault.test`;
  await page.goto('/signup?code=SEEDINVITE22');
  await expect(page.getByText('Mã mời dùng được.')).toBeVisible();
  await page.getByLabel('Tên hiển thị').fill('Người thử');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page.getByText('Đã tạo tài khoản.')).toBeVisible();
  await expect(page).toHaveURL('/');
});

test('mã mời sai thì không đăng ký được', async ({ page }) => {
  await page.goto('/signup?code=AAAAAAAAAAAA');
  await expect(page.getByText('Không có mã mời này.')).toBeVisible();
});

test('nhập mật khẩu để mở không gian password', async ({ page }) => {
  await page.goto('/s/kinh-te-vi-mo');
  await expect(page.getByText('Không gian này cần mật khẩu')).toBeVisible();
  await expect(page.getByText('Đề cương ôn tập')).toHaveCount(0);

  const field = page.getByRole('textbox', { name: 'Mật khẩu', exact: true });
  await field.fill('saimatkhau');
  await page.getByRole('button', { name: 'Mở khoá' }).click();
  await expect(page.getByText(/Mật khẩu không đúng/)).toBeVisible();

  await field.fill('matkhau1');
  await page.getByRole('button', { name: 'Mở khoá' }).click();
  await expect(page.getByText('Đề cương ôn tập')).toBeVisible();

  // Quyền giữ qua lần tải lại (phiên ẩn danh + space_grants).
  await page.reload();
  await expect(page.getByText('Đề cương ôn tập')).toBeVisible();
});

test('thành viên đăng nhập xem không gian members', async ({ page }) => {
  await page.goto('/s/lop-k1');
  await expect(page.getByText('Tài liệu này dành cho thành viên')).toBeVisible();
  await expect(page.getByText('Lịch học của lớp')).toHaveCount(0);

  await login(page, 'member@studyvault.test', '/s/lop-k1');
  await expect(page).toHaveURL(/\/s\/lop-k1$/);
  await expect(page.getByText('Lịch học của lớp')).toBeVisible();
});

test('tài khoản bị khoá không đăng nhập được', async ({ page }) => {
  await login(page, 'disabled@studyvault.test');
  await expect(page.getByText('Tài khoản đã bị khoá')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('thành viên vào /admin thấy 404', async ({ page }) => {
  await login(page, 'member@studyvault.test');
  await expect(page).toHaveURL('/');
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang');
});

test('admin tạo không gian', async ({ page }, info) => {
  const slug = `e2e-${info.project.name}-${info.retry}-${Date.now()}`;
  await login(page, 'admin@studyvault.test');
  await expect(page).toHaveURL('/');
  await page.goto('/admin/spaces/new');
  await page.getByLabel('Tiêu đề').fill('Không gian thử E2E');
  await page.getByLabel('Đường dẫn').fill(slug);
  await page.getByRole('button', { name: 'Tạo không gian' }).click();
  await expect(
    page.getByText('Đã tạo không gian. Không gian đang ở trạng thái nháp.'),
  ).toBeVisible();

  await page.goto('/admin/spaces');
  await expect(page.getByText('Không gian thử E2E').first()).toBeVisible();
});

test('admin tạo, khoá rồi xoá tài khoản (Edge Function admin-users)', async ({ page }, info) => {
  const email = `e2e-user-${info.project.name}-${info.retry}-${Date.now()}@studyvault.test`;
  await login(page, 'admin@studyvault.test');
  await expect(page).toHaveURL('/');
  await page.goto('/admin/users');
  // Lần gọi đầu, edge-runtime còn tải npm:@supabase/supabase-js (cold start).
  await expect(page.getByText('member@studyvault.test')).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Thêm người dùng' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByLabel('Tên hiển thị').fill('Người E2E');
  await dialog.getByRole('textbox', { name: 'Mật khẩu tạm' }).fill('MatkhauTam123');
  await dialog.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page.getByText('Đã tạo tài khoản', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByLabel('Tìm theo tên hoặc email').fill(email);
  const actions = page.getByRole('group', { name: 'Thao tác cho Người E2E' });
  await actions.getByRole('button', { name: 'Khoá tài khoản' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Khoá', exact: true }).click();
  await expect(page.getByText('Đã khoá Người E2E')).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Mở khoá' })).toBeVisible();

  await actions.getByRole('button', { name: 'Xoá tài khoản' }).click();
  const confirm = page.getByRole('dialog');
  await confirm.getByRole('textbox').fill(email);
  await confirm.getByRole('button', { name: 'Xoá vĩnh viễn' }).click();
  await expect(page.getByText('Đã xoá tài khoản Người E2E')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Thao tác cho Người E2E' })).toHaveCount(0);
});
