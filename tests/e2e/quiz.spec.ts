import { expect, test, type Page } from '@playwright/test';
import { fakeGuestNetwork } from './support/guestNet';

// P2-63: quiz mẫu trong supabase/seed.sql (/s/triet-hoc/trac-nghiem, 5 câu, 2 phần).
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const QUIZ = '/s/triet-hoc/trac-nghiem';

// Thi thử của khách tính vào trần 10 phiên / mạng / 24 giờ: mỗi test một mạng giả riêng.
test.beforeEach(async ({ page }) => {
  await fakeGuestNetwork(page);
});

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

test('mở quiz lần đầu chỉ tải nội dung đề một lần', async ({ page }) => {
  const modes: unknown[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/rpc/get_quiz_content')) {
      modes.push((r.postDataJSON() as { p_mode: unknown }).p_mode);
    }
  });
  await openSetup(page);
  await page.waitForLoadState('networkidle');
  expect(modes).toEqual(['practice']);
});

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

  // Chỉ đồng hồ máy chạy nhanh: server báo còn giờ nên làm tiếp, đồng hồ được chỉnh lại (D-68).
  await page.clock.fastForward('15:05');
  await expect(page.getByTestId('quiz-timer')).toHaveText(/^1[45]:\d\d$/);
  await expect(page).toHaveURL(/view=play/);

  // Server cũng hết giờ.
  await page.route('**/rpc/exam_state', async (route) => {
    const response = await route.fetch();
    const state = (await response.json()) as { server_now: string };
    const late = new Date(Date.parse(state.server_now) + 905_000).toISOString();
    await route.fulfill({ response, json: { ...state, server_now: late } });
  });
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

// showExplanationInExam mặc định tắt (quiz mẫu trong seed không đặt settings).
test('thi thử: kho đáp án khoá khi đang thi; xem lại không có giải thích', async ({ page }) => {
  await openSetup(page);
  await pickMode(page, 'Thi thử');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page).toHaveURL(/view=play/);

  // Đang thi dở: kho đáp án không lộ đáp án / giải thích.
  await page.goto(`${QUIZ}?view=bank`);
  await expect(page.getByRole('heading', { name: 'Đang thi thử dở' })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Tìm câu hỏi' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page).toHaveURL(/view=play/);

  const q = await currentQuestion(page);
  await choose(page, q.correct);
  await page.getByRole('main').getByRole('button', { name: 'Nộp bài' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Nộp bài' }).click();
  await expect(page).toHaveURL(/view=result/);

  await page.getByRole('button', { name: 'Xem lại đáp án' }).click();
  await expect(page).toHaveURL(/view=review/);
  await page.getByRole('button', { name: /^Tất cả/ }).click();
  await expect(page.getByText('Bạn chọn').first()).toBeVisible();
  await expect(page.getByTestId('quiz-explanations-hidden')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Giải thích' })).toHaveCount(0);
  await expect(page.getByText('Đó là quan điểm')).toHaveCount(0);

  // Đã nộp: kho đáp án mở lại. Quiz "cả hai" theo công tắc (D-51): tắt → kho chỉ có câu hỏi.
  await page.goto(`${QUIZ}?view=bank`);
  await expect(page.getByRole('searchbox', { name: 'Tìm câu hỏi' })).toBeVisible();
  await expect(page.getByTestId('bank-mode-note')).toHaveText(
    'Người soạn chưa cho xem đáp án: kho chỉ có câu hỏi.',
  );
  await expect(page.getByText('Phương thức tồn tại của vật chất là gì?')).toBeVisible();
  await expect(page.getByText('Đó là quan điểm', { exact: false })).toHaveCount(0);
});
