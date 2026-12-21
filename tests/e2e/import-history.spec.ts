import { expect, test, type Page } from '@playwright/test';

// P6-07 / P6-08 / P6-25: "Đã lưu · Hoàn tác" ở wizard, Lịch sử nhập ở trang soạn quiz, trang Mẫu
// prompt (admin) và nút tải Claude Skill. Cần 012_import_history trên Supabase local có seed.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const DRAFT_SPACE = 'b0000000-0000-4000-8000-000000000005';
const FENCE = '```';

function reply(questions: unknown[]) {
  const doc = {
    format: 'studyvault.quiz',
    version: 1,
    title: 'Lịch sử nhập E2E',
    sections: [{ key: 'p1', title: 'Phần 1', questions }],
  };
  return `${FENCE}json\n${JSON.stringify(doc, null, 2)}\n${FENCE}\nHẾT`;
}

const q = (n: number) => ({
  n,
  stem: `Câu lịch sử nhập ${n} (${Date.now()})`,
  options: ['Một', 'Hai', 'Ba'],
  answer: 'A',
});

async function login(page: Page, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill('admin@studyvault.test');
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill('Matkhau123!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(next.replace(/[/?]/g, '\\$&')));
}

async function saveNewQuiz(page: Page, slug: string) {
  await page.goto(`/admin/import?space=${DRAFT_SPACE}&step=paste`);
  await page.getByRole('textbox', { name: 'Kết quả của Claude' }).fill(reply([q(1), q(2)]));
  await page.getByRole('button', { name: 'Thêm lô' }).click();
  await page.getByRole('button', { name: 'Tiếp: Kiểm tra' }).click();
  await page.getByRole('button', { name: 'Tiếp: Xem trước' }).click();
  await page.getByRole('button', { name: 'Tiếp: Lưu' }).click();
  await expect(page).toHaveURL(/step=save/);
  await page.getByRole('radio', { name: /Quiz mới/ }).click();
  await page.getByRole('textbox', { name: 'Tiêu đề' }).fill('Lịch sử nhập E2E');
  await page.getByRole('textbox', { name: 'Đường dẫn' }).fill(slug);
  await page.getByRole('button', { name: 'Lưu 2 câu' }).click();
  await expect(page.getByRole('heading', { name: 'Đã lưu' })).toBeVisible({ timeout: 15_000 });
}

test('wizard: Đã lưu · Hoàn tác, rồi Lịch sử nhập ở trang soạn quiz', async ({ page }) => {
  test.setTimeout(60_000);
  await login(page, '/admin/import');
  const slug = `lich-su-nhap-${test.info().project.name}-${Date.now()}`;
  await saveNewQuiz(page, slug);
  await expect(page.getByText('Thêm 2, sửa 0, xoá 0 câu.')).toBeVisible();
  // Lưu xong: thanh bước / Quay lại ẩn (không lưu trùng cùng lô).
  await expect(page.getByRole('navigation', { name: 'Các bước nhập' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Quay lại' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(page.getByText('Đã hoàn tác lần lưu này.')).toBeVisible();

  await page.getByRole('link', { name: /Mở trang soạn quiz/ }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/spaces/${DRAFT_SPACE}/quiz/`));
  await page.getByRole('tab', { name: 'Xuất / Nhập file' }).click();
  const history = page.getByRole('region', { name: 'Lịch sử nhập' });
  await expect(history.getByText('Đã hoàn tác', { exact: true })).toBeVisible();
  await expect(history.getByText('Dán từ Claude', { exact: false })).toBeVisible();
  await expect(history.getByRole('button', { name: /Hoàn tác lần nhập/ })).toHaveCount(0);
});

test('trang Mẫu prompt: sửa, wizard dùng bản sửa, đặt lại mặc định', async ({ page }) => {
  test.setTimeout(60_000);
  await login(page, '/admin/prompts');
  await page.goto('/admin/prompts?t=quiz-solve');
  const marker = `GIẢI ĐỀ E2E ${Date.now()}`;
  const box = page.getByRole('textbox', { name: 'Nội dung mẫu' });
  await box.fill(`${marker}\n{{SPEC_SVQF}}`);
  await page.getByRole('button', { name: 'Lưu bản sửa' }).click();
  await expect(page.getByText('Đã lưu mẫu.')).toBeVisible();

  try {
    await page.goto(`/admin/import?space=${DRAFT_SPACE}`);
    await page.getByRole('button', { name: /Giải đề trắc nghiệm/ }).click();
    await page.getByRole('button', { name: 'Tiếp: Tuỳ chọn' }).click();
    await page.getByRole('button', { name: 'Tiếp: Copy prompt' }).click();
    await expect(page.getByRole('textbox', { name: 'Prompt (chỉ đọc)' })).toHaveValue(
      new RegExp(marker),
    );
    await expect(page.getByRole('button', { name: 'Tải Claude Skill (.zip)' })).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Tải Claude Skill (.zip)' }).click();
    expect((await download).suggestedFilename()).toBe('studyvault-import-skill.zip');
  } finally {
    await page.goto('/admin/prompts?t=quiz-solve');
    await page.getByRole('button', { name: 'Đặt lại mặc định' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Đặt lại' }).click();
    await expect(page.getByText('Đã đặt lại mặc định.')).toBeVisible();
  }
});
