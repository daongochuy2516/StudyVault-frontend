import { expect, test, type Page } from '@playwright/test';

// P5-12 / kịch bản M5: làm bài ở trình duyệt A (điện thoại), mở trình duyệt B (máy tính) cùng tài
// khoản thấy đúng câu sai. Cần Supabase local có seed và migration 010_progress.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const PASSWORD = 'Matkhau123!';
const QUIZ = '/s/triet-hoc/trac-nghiem';

/** Đề (một đoạn đủ phân biệt) → phương án sai. Khớp quiz mẫu trong supabase/seed.sql. */
const QUESTIONS: { stem: string; wrong: string }[] = [
  { stem: 'Hình thức tồn tại', wrong: 'Linh hồn, ý niệm' },
  { stem: 'Phương thức tồn tại', wrong: 'Ý thức' },
  { stem: 'Ý thức có trước', wrong: 'Đúng' },
  { stem: 'cặp phạm trù', wrong: 'Tồn tại – tư duy' },
  { stem: 'Điều kiện ra đời', wrong: 'Nguồn gốc xã hội' },
];

async function currentQuestion(page: Page) {
  const option = page.getByRole('radio').or(page.getByRole('checkbox')).first();
  await expect(option).toBeVisible();
  for (const q of QUESTIONS) {
    if ((await page.getByText(q.stem, { exact: false }).count()) > 0) return q;
  }
  throw new Error('Không nhận ra câu hỏi đang hiện');
}

async function signUp(page: Page, email: string) {
  await page.goto('/signup?code=SEEDINVITE22');
  await expect(page.getByText('Mã mời dùng được.')).toBeVisible();
  await page.getByLabel('Tên hiển thị').fill('Người học M5');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page.getByText('Tạo tài khoản xong. Chào mừng bạn!')).toBeVisible();
}

async function login(page: Page, email: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${next.replace(/[/]/g, '\\/')}$`));
}

test('M5: làm sai ở trình duyệt A, trình duyệt B cùng tài khoản thấy câu sai', async ({
  page,
  browser,
}, info) => {
  // Email riêng cho từng project / lần chạy: hai project Playwright chạy song song không đụng nhau.
  const email = `m5-${info.project.name}-${info.retry}-${Date.now()}@studyvault.test`;

  // ---- Trình duyệt A: đăng ký, luyện tập, làm sai một câu rồi nộp ----
  await signUp(page, email);
  await page.goto(QUIZ);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trắc nghiệm ôn tập');
  const practice = page.getByRole('radio', { name: 'Luyện tập' });
  await practice.click();
  await expect(practice).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page).toHaveURL(/view=play/);

  const wrong = await currentQuestion(page);
  await page
    .getByRole('radio', { name: wrong.wrong, exact: false })
    .or(page.getByRole('checkbox', { name: wrong.wrong, exact: false }))
    .first()
    .click();
  const check = page.getByRole('button', { name: 'Kiểm tra' });
  if (await check.isVisible()) await check.click();
  await expect(page.getByTestId('quiz-feedback-live')).toContainText('Chưa đúng');

  await page.getByRole('main').getByRole('button', { name: 'Kết thúc' }).first().click();
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Kết thúc' }).click();
  await expect(page).toHaveURL(/view=result/);
  await expect(page.getByText('Đã lưu vào tài khoản')).toBeVisible();

  // ---- Trình duyệt B: phiên mới hoàn toàn (không chung localStorage), cùng tài khoản ----
  const other = await browser.newContext({
    baseURL: info.project.use.baseURL,
    viewport: { width: 1280, height: 800 },
  });
  try {
    const pageB = await other.newPage();
    await login(pageB, email, QUIZ);
    await expect(pageB.getByRole('heading', { level: 1 })).toHaveText('Trắc nghiệm ôn tập');
    // Không có câu sai của khách trên trình duyệt này nên không hỏi gộp dữ liệu.
    await expect(pageB.getByRole('dialog')).toHaveCount(0);
    const retry = pageB.getByRole('button', { name: 'Làm lại 1 câu sai (mọi thiết bị)' });
    await expect(retry).toBeVisible();

    // Trang /me liệt kê quiz với câu sai còn lại.
    await pageB.goto('/me');
    await expect(pageB.getByRole('heading', { level: 1, name: 'Tiến độ của tôi' })).toBeVisible();
    const card = pageB.getByRole('listitem').filter({
      has: pageB.getByRole('link', { name: 'Trắc nghiệm ôn tập' }),
    });
    await expect(card.getByText(/1 câu sai còn lại/)).toBeVisible();
    await expect(card.getByText('1 lượt')).toBeVisible();

    // Làm lại câu sai ở B: đúng câu đã sai ở A.
    await card.getByRole('link', { name: /Làm lại câu sai/ }).click();
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(pageB).toHaveURL(/view=play/);
    await expect(pageB.getByText('Câu 1/1')).toBeVisible();
    expect((await currentQuestion(pageB)).stem).toBe(wrong.stem);
  } finally {
    await other.close();
  }
});
