import { expect, test } from '@playwright/test';

test('trang chủ mở được và đổi theme không cần tải lại', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chào mừng tới StudyVault');

  const html = page.locator('html');
  const before = await html.getAttribute('data-theme');
  await page.getByRole('button', { name: /^Giao diện:/ }).click();
  await page.getByRole('menuitemradio', { name: before === 'dark' ? 'Sáng' : 'Tối' }).click();
  await expect(html).not.toHaveAttribute('data-theme', before ?? '');

  // Quay lại "Theo hệ thống": bỏ lựa chọn đã lưu
  await page.getByRole('button', { name: /^Giao diện:/ }).click();
  await page.getByRole('menuitemradio', { name: 'Theo hệ thống' }).click();
  await expect(html).toHaveAttribute('data-theme', before ?? '');
  expect(await page.evaluate(() => localStorage.getItem('sv.theme'))).toBeNull();
});

test('theme đã chọn giữ nguyên sau khi tải lại', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('sv.theme', 'dark'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('đường dẫn lạ hiện trang 404 trong app', async ({ page }) => {
  await page.goto('/khong-co-trang-nay');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang');
  await page.getByRole('link', { name: 'Về trang chủ' }).click();
  await expect(page).toHaveURL('/');
});
