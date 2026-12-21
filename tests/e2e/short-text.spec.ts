import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { parseQuizInput } from '../../src/formats';
import { purgeItem } from './support/trash';

// P6-11 (câu short_text, đầu cuối) + P6-12 (lịch ôn hiện ở màn kết quả và /me). Spec tự tạo một
// quiz short_text đã xuất bản trong không gian công khai của seed (triet-hoc), xoá khi xong.
// Cần Supabase local có seed và migration 013_srs (E2E_SUPABASE=1).
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const API = process.env.VITE_SUPABASE_URL ?? 'http://localhost:54321';
// Mặc định: khoá publishable mặc định của Supabase CLI (local, không bí mật).
const KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const PUBLIC_SPACE = 'b0000000-0000-4000-8000-000000000001';
const SPACE_SLUG = 'triet-hoc';
const PASSWORD = 'Matkhau123!';
const TITLE = 'Điền đáp án ngắn';

const CAPITAL = 'Thủ đô của Việt Nam là thành phố nào?';
const AUTHOR = 'Ai đọc Tuyên ngôn độc lập ngày 2/9/1945?';

const question = (number: number, stem: string, answer: string[], explanation: string) => ({
  number,
  type: 'short_text' as const,
  stem_md: stem,
  options: [],
  answer,
  explanation_md: explanation,
  lock_options: false,
  tags: [],
  difficulty: null,
  source_ref: null,
  flags: [],
});

const PAYLOAD = {
  title: null,
  language: 'vi',
  sections: [
    {
      key: 'st',
      title: 'Điền đáp án',
      description: null,
      questions: [
        question(1, CAPITAL, ['Hà Nội'], 'Hà Nội là thủ đô từ năm 1976.'),
        question(2, AUTHOR, ['Hồ Chí Minh', 'Nguyễn Ái Quốc'], 'Tại Quảng trường Ba Đình.'),
      ],
    },
  ],
};

async function adminRpc(request: APIRequestContext) {
  const login = await request.post(`${API}/auth/v1/token?grant_type=password`, {
    headers: { apikey: KEY },
    data: { email: 'admin@studyvault.test', password: PASSWORD },
  });
  expect(login.ok()).toBeTruthy();
  const { access_token: token } = (await login.json()) as { access_token: string };
  const headers = { apikey: KEY, Authorization: `Bearer ${token}` };
  const rpc = async (fn: string, data: unknown) => {
    const res = await request.post(`${API}/rest/v1/rpc/${fn}`, { headers, data });
    expect(res.ok(), `${fn}: ${await res.text()}`).toBeTruthy();
    return (await res.json()) as unknown;
  };
  return { headers, rpc, token };
}

/**
 * Tạo quiz short_text đã xuất bản, chạy `fn`, rồi xoá mục (kể cả khi test lỗi). `settings`: bản vá
 * save_quiz_settings (ví dụ chỉ luyện tập để kho đáp án đầy đủ, D-51).
 */
async function withQuiz(
  request: APIRequestContext,
  tag: string,
  fn: (
    slug: string,
    id: string,
    rpc: (fn: string, data: unknown) => Promise<unknown>,
  ) => Promise<void>,
  settings?: Record<string, unknown>,
) {
  const { headers, rpc, token } = await adminRpc(request);
  const slug = `short-text-${tag}-${Date.now()}`;
  const created = await request.post(`${API}/rest/v1/items`, {
    headers: { ...headers, Prefer: 'return=representation' },
    data: { space_id: PUBLIC_SPACE, type: 'quiz', slug, title: TITLE, status: 'published' },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const [{ id }] = (await created.json()) as { id: string }[];
  try {
    await rpc('import_quiz', { p_item_id: id, p_payload: PAYLOAD, p_mode: 'replace_all' });
    if (settings) await rpc('save_quiz_settings', { p_item_id: id, p_settings: settings });
    await fn(slug, id, rpc);
  } finally {
    // 022_lockdown: client không xoá thẳng bảng items; vào thùng rác rồi xoá vĩnh viễn.
    await purgeItem({ api: API, key: KEY, bearer: token }, id);
  }
}

async function openSetup(page: Page, slug: string, mode: 'Luyện tập' | 'Thi thử') {
  await page.goto(`/s/${SPACE_SLUG}/${slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
  const radio = page.getByRole('radio', { name: mode });
  await radio.click();
  await expect(radio).toHaveAttribute('aria-checked', 'true');
}

/** Đề đang hiện (thứ tự câu có thể bị trộn). */
async function currentStem(page: Page) {
  await expect(page.getByRole('textbox', { name: 'Câu trả lời của bạn' })).toBeVisible();
  for (const stem of [CAPITAL, AUTHOR]) {
    if ((await page.getByText(stem, { exact: true }).count()) > 0) return stem;
  }
  throw new Error('Không nhận ra câu hỏi đang hiện');
}

async function finish(page: Page) {
  await page
    .getByRole('main')
    .getByRole('button', { name: /Kết thúc|Nộp bài/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible()) {
    await dialog.getByRole('button', { name: /Kết thúc|Nộp bài/ }).click();
  }
  await expect(page).toHaveURL(/view=result/);
}

test('khách: luyện tập short_text (không dấu, NBSP, hoa thường), xem lại, kho đáp án tìm theo đáp án', async ({
  page,
  request,
}, info) => {
  await withQuiz(
    request,
    `guest-${info.project.name}`,
    async (slug) => {
      await openSetup(page, slug, 'Luyện tập');
      await page.getByRole('button', { name: 'Bắt đầu' }).click();
      await expect(page).toHaveURL(/view=play/);

      for (let i = 0; i < 2; i++) {
        const stem = await currentStem(page);
        const input = page.getByRole('textbox', { name: 'Câu trả lời của bạn' });
        await expect(input).toHaveAttribute('maxlength', '500');
        if (stem === CAPITAL) {
          await input.fill('  HA\u00a0NOI ');
          await input.press('Enter');
          await expect(page.getByTestId('quiz-feedback-live')).toHaveText('Chính xác!');
        } else {
          await input.fill('Nguyễn Tất Thành');
          await input.press('Enter');
          await expect(page.getByTestId('quiz-feedback-live')).toHaveText(
            'Chưa đúng. Đáp án đúng: Hồ Chí Minh / Nguyễn Ái Quốc',
          );
        }
        await expect(input).toBeDisabled();
        if (i === 0) await page.getByRole('button', { name: 'Câu tiếp' }).first().click();
      }

      await finish(page);
      await expect(page.getByText('Bạn trả lời đúng 1/2 câu.')).toBeVisible();

      await page.getByRole('button', { name: 'Xem lại đáp án' }).click();
      await expect(page).toHaveURL(/view=review/);
      const wrong = page.getByRole('listitem').filter({ hasText: AUTHOR });
      await expect(wrong.getByText('Nguyễn Tất Thành')).toBeVisible();
      await expect(wrong.getByText('Hồ Chí Minh / Nguyễn Ái Quốc')).toBeVisible();

      await page.goto(`/s/${SPACE_SLUG}/${slug}?view=bank`);
      await page.getByRole('searchbox', { name: 'Tìm câu hỏi' }).fill('nguyen ai quoc');
      await expect(page.getByText(AUTHOR)).toBeVisible();
      await expect(page.getByText(CAPITAL)).toHaveCount(0);
      await expect(page.locator('mark', { hasText: 'Nguyễn Ái Quốc' })).toBeVisible();
      // Quiz chỉ luyện tập: kho đáp án đầy đủ (quiz "cả hai" mà công tắc tắt chỉ có câu hỏi, D-51).
    },
    { modes: ['practice'] },
  );
});

test('short_text qua SVQF: export_quiz rồi đọc lại không mất đáp án chấp nhận', async ({
  request,
}) => {
  test.skip(test.info().project.name === 'mobile', 'Chỉ gọi API, một project là đủ');
  await withQuiz(request, 'svqf', async (_slug, id, rpc) => {
    const exported = await rpc('export_quiz', { p_item_id: id });
    const parsed = parseQuizInput(JSON.stringify(exported));
    expect(parsed.errors).toEqual([]);
    const questions = parsed.data!.sections.flatMap((s) => s.questions);
    expect(questions.map((q) => [q.type, q.answer])).toEqual([
      ['short_text', ['Hà Nội']],
      ['short_text', ['Hồ Chí Minh', 'Nguyễn Ái Quốc']],
    ]);
  });
});

test('tài khoản: server chấm short_text giống client, màn kết quả báo lần ôn tới, /me có thẻ "Hôm nay cần ôn"', async ({
  page,
  request,
}, info) => {
  const email = `st-${info.project.name}-${info.retry}-${Date.now()}@studyvault.test`;
  await withQuiz(request, `acc-${info.project.name}`, async (slug) => {
    await page.goto('/signup?code=SEEDINVITE22');
    await expect(page.getByText('Mã mời dùng được.')).toBeVisible();
    await page.getByLabel('Tên hiển thị').fill('Người ôn tập');
    await page.getByLabel('Email').fill(email);
    await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await expect(page.getByText('Tạo tài khoản xong. Chào mừng bạn!')).toBeVisible();

    await openSetup(page, slug, 'Thi thử');
    // Tài khoản mới: chưa có câu đến hạn nên không có thẻ ôn tập.
    await expect(page.getByTestId('due-review-card')).toHaveCount(0);
    await page.getByRole('button', { name: 'Bắt đầu' }).click();
    for (let i = 0; i < 2; i++) {
      const stem = await currentStem(page);
      const input = page.getByRole('textbox', { name: 'Câu trả lời của bạn' });
      // Đúng: dạng NFD + khoảng trắng Unicode; sai: một đáp án khác.
      await input.fill(stem === CAPITAL ? 'ha\u0300\u3000no\u0302\u0323i' : 'Võ Nguyên Giáp');
      if (i === 0) await page.getByRole('button', { name: 'Câu tiếp' }).first().click();
    }
    await finish(page);
    await expect(page.getByText('Bạn trả lời đúng 1/2 câu.')).toBeVisible();
    await expect(page.getByText('Đã lưu vào tài khoản')).toBeVisible();
    // Server chấm lại cùng kết quả (1 sai) → câu sai ôn lại sau 10 phút.
    await expect(page.getByTestId('next-review')).toContainText('Lần ôn tới:');
    await expect(page.getByTestId('next-review')).toContainText(/phút/);

    await page.goto('/me');
    const due = page.getByTestId('due-today');
    await expect(due.getByRole('heading', { name: 'Hôm nay cần ôn' })).toBeVisible();
    await expect(due.getByText('Hôm nay không có câu nào đến hạn ôn.')).toBeVisible();
    const card = page
      .getByRole('listitem')
      .filter({ has: page.getByRole('link', { name: TITLE }) });
    await expect(card.getByText(/1 câu sai còn lại/)).toBeVisible();

    // Vào từ link "Ôn tập đến hạn" khi chưa có câu nào tới hạn: thẻ báo trống kèm lần ôn tới.
    await page.goto(`/s/${SPACE_SLUG}/${slug}?preset=due`);
    const review = page.getByTestId('due-review-card');
    await expect(review.getByText('Hôm nay không còn câu nào cần ôn ở quiz này.')).toBeVisible();
    await expect(review.getByText(/Lần ôn tới:/)).toBeVisible();
  });
});
