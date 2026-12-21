import { expect, test, type Page } from '@playwright/test';

// UC-04 (Phase 3): kết quả có lỗi cố ý → prompt sửa lỗi → dán lại câu đã sửa → hết lỗi → lưu
// vào một quiz mới trong không gian nháp của seed.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const DRAFT_SPACE = 'b0000000-0000-4000-8000-000000000005';
const FENCE = '```';

function reply(questions: unknown[], status = 'HẾT') {
  const doc = {
    format: 'studyvault.quiz',
    version: 1,
    title: 'Ôn tập E2E',
    sections: [{ key: 'p1', title: 'Phần 1', questions }],
  };
  return `${FENCE}json\n${JSON.stringify(doc, null, 2)}\n${FENCE}\n${status}`;
}

const q = (n: number, answer = 'A') => ({
  n,
  stem: `Câu hỏi thử số ${n} (${Date.now()})`,
  options: ['Một', 'Hai', 'Ba', 'Bốn'],
  answer,
});

async function login(page: Page) {
  await page.goto('/login?next=%2Fadmin%2Fimport');
  await page.getByLabel('Email').fill('admin@studyvault.test');
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill('Matkhau123!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/import/);
}

test('nhập bằng AI: lỗi → prompt sửa lỗi → dán bản sửa → lưu quiz mới', async ({ page }) => {
  test.setTimeout(60_000);
  await login(page);
  await page.goto(`/admin/import?space=${DRAFT_SPACE}`);
  await page
    .getByRole('button', { name: 'Dán kết quả ngay' })
    .or(page.getByRole('link', { name: 'Dán kết quả ngay' }))
    .first()
    .click();

  const box = page.getByRole('textbox', { name: 'Kết quả của Claude' });
  // Câu 2 có đáp án "E" nhưng chỉ có 4 phương án.
  await box.fill(reply([q(1), q(2, 'E'), q(3)]));
  await page.getByRole('button', { name: 'Thêm lô' }).click();
  await expect(page.getByText('Đã thêm lô.')).toBeVisible();

  await page.getByRole('button', { name: 'Tiếp: Kiểm tra' }).click();
  await expect(page).toHaveURL(/step=check/);
  await expect(page.getByText(/Câu lỗi chưa được lưu/)).toBeVisible();

  await page.getByRole('button', { name: 'Tạo prompt sửa lỗi' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Câu 2');
  await expect(dialog).toContainText('"E"');
  await dialog.getByRole('button', { name: 'Đi tới bước dán' }).click();
  await expect(page).toHaveURL(/step=paste/);

  // Claude trả lại đúng câu 2 đã sửa: thay câu lỗi, không thêm câu.
  await box.fill(reply([q(2, 'B')]));
  await page.getByRole('button', { name: 'Thêm lô' }).click();
  await expect(page.getByText('thay 1 câu')).toBeVisible();

  await page.getByRole('button', { name: 'Tiếp: Kiểm tra' }).click();
  await expect(page.getByText(/Câu lỗi chưa được lưu/)).toHaveCount(0);

  await page.getByRole('button', { name: 'Tiếp: Xem trước' }).click();
  await expect(page).toHaveURL(/step=preview/);
  await page
    .getByRole('button', { name: 'Tiếp: Lưu' })
    .or(page.getByRole('button', { name: 'Sang bước Lưu' }))
    .first()
    .click();
  await expect(page).toHaveURL(/step=save/);

  await page.getByRole('radio', { name: /Quiz mới/ }).click();
  await page.getByRole('textbox', { name: 'Tiêu đề' }).fill('Ôn tập E2E');
  await page
    .getByRole('textbox', { name: 'Đường dẫn' })
    .fill(`on-tap-e2e-${test.info().project.name}-${Date.now()}`);
  await page.getByRole('button', { name: 'Lưu 3 câu' }).click();
  // Sau khi lưu, wizard ở lại bước Lưu (D-37: có nút hoàn tác); người dùng tự mở trang soạn.
  await page.getByRole('link', { name: 'Mở trang soạn quiz' }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/spaces/${DRAFT_SPACE}/quiz/`), {
    timeout: 15_000,
  });
  await expect(page.getByText(/3 câu/).first()).toBeVisible();
});
