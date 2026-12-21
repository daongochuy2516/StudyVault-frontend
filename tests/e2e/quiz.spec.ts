import { expect, test, type Page } from '@playwright/test';

// P2-63: quiz mẫu trong supabase/seed.sql (/s/triet-hoc/trac-nghiem, 5 câu, 2 phần).
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const QUIZ = '/s/triet-hoc/trac-nghiem';

/** Đề (một đoạn đủ phân biệt) → các phương án đúng. Thứ tự câu / phương án có thể bị trộn. */
const ANSWERS: { stem: string; correct: string[]; wrong: string }[] = [
  { stem: 'Hình thức tồn tại', correct: ['Không gian, thời gian'], wrong: 'Linh hồn, ý niệm' },
  { stem: 'Phương thức tồn tại', correct: ['Vận động'], wrong: 'Ý thức' },
  { stem: 'Ý thức có trước', correct: ['Sai'], wrong: 'Đúng' },
  {
    stem: 'cặp phạm trù',
    correct: ['Cái chung – cái riêng', 'Nguyên nhân – kết quả'],
    wrong: 'Tồn tại – tư duy',
  },
  { stem: 'Điều kiện ra đời', correct: ['Cả A và B'], wrong: 'Nguồn gốc xã hội' },
];

async function openSetup(page: Page) {
  await page.goto(QUIZ);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trắc nghiệm ôn tập');
  await expect(page.getByRole('button', { name: 'Bắt đầu' })).toBeVisible();
}

async function pickMode(page: Page, mode: 'Luyện tập' | 'Thi thử') {
  const radio = page.getByRole('radio', { name: mode });
  await radio.click();
  await expect(radio).toHaveAttribute('aria-checked', 'true');
}

/** Câu đang hiện (tìm theo đề). */
async function currentQuestion(page: Page) {
  const option = page.getByRole('radio').or(page.getByRole('checkbox')).first();
  await expect(option).toBeVisible();
  for (const a of ANSWERS) {
    if ((await page.getByText(a.stem, { exact: false }).count()) > 0) return a;
  }
  throw new Error('Không nhận ra câu hỏi đang hiện');
}

async function choose(page: Page, texts: string[]) {
  for (const text of texts) {
    await page
      .getByRole('radio', { name: text, exact: false })
      .or(page.getByRole('checkbox', { name: text, exact: false }))
      .first()
      .click();
  }
  const check = page.getByRole('button', { name: 'Kiểm tra' });
  if (await check.isVisible()) await check.click();
}

test('luyện tập 5 câu, rồi làm lại câu sai', async ({ page }) => {
  await openSetup(page);
  await pickMode(page, 'Luyện tập');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page).toHaveURL(/view=play/);

  let wrongStem = '';
  for (let i = 0; i < 5; i++) {
    await expect(page.getByText(`Câu ${i + 1}/5`)).toBeVisible();
    const q = await currentQuestion(page);
    // Cố ý sai câu đầu tiên gặp phải để có câu cho "Làm lại câu sai".
    if (i === 0) {
      wrongStem = q.stem;
      await choose(page, [q.wrong]);
      await expect(page.getByTestId('quiz-feedback-live')).toContainText('Chưa đúng');
    } else {
      await choose(page, q.correct);
      await expect(page.getByTestId('quiz-feedback-live')).toContainText('Chính xác');
    }
    if (i < 4) await page.getByRole('button', { name: 'Câu tiếp' }).click();
  }
  await page.getByRole('main').getByRole('button', { name: 'Kết thúc' }).first().click();
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Kết thúc' }).click();

  await expect(page).toHaveURL(/view=result/);
  await expect(page.getByText('Bạn trả lời đúng 4/5 câu.')).toBeVisible();

  await page.getByRole('button', { name: 'Làm lại câu sai (1)' }).click();
  await expect(page).toHaveURL(/view=play/);
  await expect(page.getByText('Câu 1/1')).toBeVisible();
  const q = await currentQuestion(page);
  expect(q.stem).toBe(wrongStem);
  await choose(page, q.correct);
  await expect(page.getByTestId('quiz-feedback-live')).toContainText('Chính xác');
  await page.getByRole('main').getByRole('button', { name: 'Kết thúc' }).first().click();
  if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Kết thúc' }).click();
  await expect(page.getByText('Bạn trả lời đúng 1/1 câu.')).toBeVisible();
});

test('thi thử hết giờ thì tự nộp', async ({ page }) => {
  await page.clock.install();
  await openSetup(page);
  await pickMode(page, 'Thi thử');
  await page.getByRole('button', { name: '15 phút' }).click();
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page).toHaveURL(/view=play/);
  const q = await currentQuestion(page);
  await choose(page, q.correct);
  // Thi thử: không hiện đúng / sai trước khi nộp.
  await expect(page.getByTestId('quiz-feedback-live')).not.toContainText('Chính xác');

  await page.clock.fastForward('15:05');
  await expect(page).toHaveURL(/view=result/);
  await expect(page.getByText('Hết giờ, đã tự nộp')).toBeVisible();
  await expect(page.getByText('Bạn trả lời đúng 1/5 câu.')).toBeVisible();
});

test('Ctrl K mở kho đáp án và tìm không dấu', async ({ page }) => {
  await openSetup(page);
  await page.keyboard.press('Control+k');
  await expect(page).toHaveURL(/view=bank/);
  const search = page
    .getByRole('searchbox', { name: 'Tìm câu hỏi' })
    .or(page.getByRole('textbox', { name: 'Tìm câu hỏi' }));
  await expect(search).toBeFocused();
  await expect(page.getByText('5 câu', { exact: true })).toBeVisible();
  await search.fill('phuong thuc ton tai');
  await expect(page.getByText('1 câu khớp')).toBeVisible();
  await expect(page.getByText('Phương thức tồn tại của vật chất là gì?')).toBeVisible();
  await expect(page).toHaveURL(/q=phuong/);
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');
});
