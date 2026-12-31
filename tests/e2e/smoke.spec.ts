import { expect, test } from '@playwright/test';

test('trang chủ mở được và đổi theme không cần tải lại', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tài liệu ôn thi');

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

test('hình nền của khách: chọn ảnh, tải lại vẫn còn, tắt được', async ({ page }) => {
  await page.goto('/');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'teal';
    ctx.fillRect(0, 0, 320, 180);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  const openDialog = async () => {
    await page.getByRole('button', { name: /^Giao diện:/ }).click();
    await page.getByRole('menuitem', { name: 'Hình nền…' }).click();
  };

  await openDialog();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'nen.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await expect(page.getByTestId('wallpaper')).toBeAttached();

  await page.reload();
  await expect(page.getByTestId('wallpaper').locator('img')).toHaveAttribute(
    'src',
    /^data:image\/(webp|jpeg);base64,/,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await openDialog();
  await page.getByRole('button', { name: 'Không dùng' }).click();
  await expect(page.getByTestId('wallpaper')).not.toBeAttached();
});

test('hình nền: tải hộp thoại lỗi thì chỉ báo, trang còn nguyên', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button', { name: /^Giao diện:/ }).click();
  await page.getByRole('menuitem', { name: 'Hình nền…' }).click();
  await expect(page.getByText(/Không kết nối được máy chủ/).first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tài liệu ôn thi');
});
