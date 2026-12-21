import { expect, test, type Page } from '@playwright/test';

// Phase 7 (D-54): trang /admin/agent tạo prompt cho AI của người dùng. Mỗi mục tiêu: Copy prompt chép đúng
// khung prompt (có lời dặn chung, không tên nhà cung cấp); nút bước tiếp dẫn tới wizard (mẫu chọn sẵn, bước
// Dán), trình nhập đề PDF hoặc tab Mục của không gian.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const GOALS = [
  { id: 'quiz-extract', title: 'Trích câu hỏi có sẵn', next: 'wizard' },
  { id: 'quiz-generate', title: 'Soạn câu hỏi mới', next: 'wizard' },
  { id: 'quiz-solve', title: 'Giải đề trắc nghiệm', next: 'wizard' },
  { id: 'lesson-convert', title: 'Chuyển tài liệu thành bài học', next: 'wizard' },
  { id: 'lesson-solve-exam', title: 'Giải đề tự luận thành bài học', next: 'wizard' },
  { id: 'paper-key', title: 'Bảng đáp án cho đề PDF', next: 'paper' },
  { id: 'pdf-reading', title: 'Tạo file PDF để đọc', next: 'pdf-item' },
  { id: 'pdf-exam', title: 'Tạo đề thi PDF kèm đáp án', next: 'paper' },
] as const;

const VENDOR_RE = /claude|anthropic|chatgpt|openai|gemini|copilot/i;

async function login(page: Page) {
  await page.goto('/login?next=%2Fadmin%2Fagent');
  await page.getByLabel('Email').fill('admin@studyvault.test');
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill('Matkhau123!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/agent/);
}

test('onboarding: copy prompt cho từng mục tiêu', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page);
  for (const goal of GOALS) {
    await page.getByRole('button', { name: new RegExp(`^${goal.title}`) }).click();
    await expect(page).toHaveURL(new RegExp(`goal=${goal.id}$`));
    const box = page.getByRole('textbox', { name: 'Prompt (chỉ đọc)' });
    await expect(box).toHaveValue(/^\[StudyVault · lời dặn chung cho trợ lý AI v\d+\]/);
    await page.getByRole('button', { name: 'Copy prompt' }).click();
    await expect(page.getByRole('button', { name: 'Đã copy ✓' })).toBeVisible();
    // Clipboard của Windows đổi \n thành \r\n.
    const copied = (await page.evaluate(() => navigator.clipboard.readText())).replace(
      /\r\n/g,
      '\n',
    );
    expect(copied).toBe(await box.inputValue());
    expect(copied).not.toMatch(VENDOR_RE);
    expect(copied).not.toMatch(/\{\{\w+\}\}/);
    expect(copied.length).toBeLessThanOrEqual(24_000);
    if (goal.id.startsWith('pdf-')) {
      await expect(page.getByText('AI trả lời “KHÔNG TẠO ĐƯỢC PDF”?')).toBeVisible();
    }
  }
  expect(errors).toEqual([]);
});

test('onboarding: nút bước tiếp dẫn đúng chỗ', async ({ page }) => {
  test.setTimeout(60_000);
  await login(page);

  // Wizard: mẫu chọn sẵn, mở bước Dán, ?template= bị bỏ khỏi URL.
  await page.goto('/admin/agent?goal=quiz-solve');
  await page.getByRole('link', { name: 'Dán kết quả vào trình nhập' }).click();
  await expect(page).toHaveURL(/\/admin\/import\?step=paste$/);
  await expect(page.getByRole('textbox', { name: 'Kết quả của Claude' })).toBeVisible();
  // Quay lại bước Chọn mẫu: mẫu "Giải đề" đang được chọn.
  await page.goto('/admin/import');
  await expect(
    page.getByRole('button', { name: /^Giải đề trắc nghiệm/, pressed: true }),
  ).toBeVisible();

  // Đề thi PDF.
  await page.goto('/admin/agent?goal=pdf-exam');
  await page.getByRole('link', { name: 'Mở trình nhập đề PDF' }).click();
  await expect(page).toHaveURL(/\/admin\/import\/paper$/);

  // Tạo file PDF để đọc → tab Mục của không gian đã chọn.
  await page.goto('/admin/agent?goal=pdf-reading');
  await page.getByRole('combobox', { name: 'Không gian' }).click();
  await page.getByRole('option').first().click();
  await page.getByRole('link', { name: 'Mở các mục của không gian' }).click();
  await expect(page).toHaveURL(/\/admin\/spaces\/[^/?]+\?tab=items$/);

  // Gợi ý thay thế khi AI không tạo được PDF.
  await page.goto('/admin/agent?goal=pdf-reading');
  await page.getByRole('link', { name: 'Chuyển sang “Chuyển tài liệu thành bài học”' }).click();
  await expect(page).toHaveURL(/goal=lesson-convert$/);
});

test('onboarding: bản nháp cũ của mẫu khác không bị đọc theo mẫu mới', async ({ page }) => {
  await login(page);
  // Bản nháp quiz có một lô đã dán.
  await page.goto('/admin/import');
  await page.getByRole('button', { name: /^Trích câu hỏi có sẵn/ }).click();
  await page.goto('/admin/import?step=paste');
  await page.getByRole('textbox', { name: 'Kết quả của Claude' }).fill('{"svqf": 1}');
  await page.getByRole('button', { name: 'Thêm lô', exact: true }).click();
  await expect(page.getByText('Đã thêm lô.')).toBeVisible();

  // Nút bước tiếp của mục tiêu bài học: không đổi mẫu, về bước 1, báo bản nháp cũ.
  await page.goto('/admin/agent?goal=lesson-convert');
  await page.getByRole('link', { name: 'Dán kết quả vào trình nhập' }).click();
  await expect(page).toHaveURL(/\/admin\/import$/);
  await expect(page.getByText(/Trình nhập còn bản nháp cũ \(1 lô đã dán\)/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^Trích câu hỏi có sẵn/, pressed: true }),
  ).toBeVisible();
});

test('wizard: ô lựa chọn ở bước 1 dẫn tới trang AI của bạn', async ({ page }) => {
  await login(page);
  await page.goto('/admin/import');
  await page.getByRole('link', { name: 'Mở Hướng dẫn AI của bạn' }).click();
  await expect(page).toHaveURL(/\/admin\/agent$/);
  await expect(page.getByRole('heading', { name: 'Hướng dẫn AI của bạn' })).toBeVisible();
});
