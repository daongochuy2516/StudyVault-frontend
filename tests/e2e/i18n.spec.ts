import { expect, test, type Page } from '@playwright/test';

// W15 (P6-22, D-49): đổi giao diện sang tiếng Anh, lựa chọn còn sau khi tải lại, <html lang> đổi
// theo; khách (nhóm Ngôn ngữ trong menu giao diện trên header) và người đã đăng nhập (menu tài
// khoản). Cần Supabase local có seed.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const PASSWORD = 'Matkhau123!';

/** Khách chọn ngôn ngữ: mở menu giao diện trên header rồi bấm mục ngôn ngữ. */
async function pickLanguage(page: Page, name: string) {
  await page.getByRole('button', { name: /^(Giao diện|Theme):/ }).click();
  await page.getByRole('menuitemradio', { name }).click();
}

async function login(page: Page, email: string, next = '/') {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}

test('khách đổi sang English trong menu giao diện, tải lại vẫn English, đổi lại được', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await pickLanguage(page, 'English');

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: /^Theme:/ }).click();
  await expect(
    page.getByRole('group', { name: 'Language' }).getByRole('menuitemradio', { name: 'English' }),
  ).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('link', { name: 'Sign in' }).filter({ visible: true }).first(),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('sv.lang'))).toBe('en');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(
    page.getByRole('link', { name: 'Sign in' }).filter({ visible: true }).first(),
  ).toBeVisible();

  // Trang khác cũng tiếng Anh, kể cả /help.
  await page.goto('/help');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Help');
  await expect(page.getByRole('heading', { level: 2, name: 'Import with AI' })).toBeVisible();

  await pickLanguage(page, 'Tiếng Việt');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hướng dẫn');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
});

test.describe('trình duyệt tiếng Anh, lần đầu vào', () => {
  test.use({ locale: 'en-US' });

  test('gợi ý English khi chưa chọn; chọn Tiếng Việt thì nhớ', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    // Gợi ý không được lưu thành lựa chọn.
    expect(await page.evaluate(() => localStorage.getItem('sv.lang'))).toBeNull();
    await pickLanguage(page, 'Tiếng Việt');
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  });
});

test('người đã đăng nhập đổi ngôn ngữ trong menu tài khoản', async ({ page }) => {
  await login(page, 'member@studyvault.test', '/account');
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tài khoản');

  await page.getByRole('button', { name: 'Mở menu tài khoản' }).click();
  await page.getByRole('menuitem', { name: 'Đổi ngôn ngữ sang English' }).click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account');
  // Vẫn ở trang cũ và vẫn đăng nhập.
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible();

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account');

  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Switch language to Tiếng Việt' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tài khoản');
});
