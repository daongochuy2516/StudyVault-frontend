import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { fakeGuestNetwork } from './support/guestNet';
import { purgeItem } from './support/trash';

// Batch E (D-51, D-53) + giấu đề (D-74): quiz chỉ thi (kín) chấm trên máy chủ. Trước khi bấm Bắt đầu,
// không phản hồi nào có chữ, ảnh hay file của đề. Quét mạng: ghi lại MỌI phản hồi của
// Supabase (/rest/v1, /functions/v1) từ lúc mở quiz tới trước khi nộp, với khách và tài khoản, rồi
// khẳng định không có đáp án / lời giải / ảnh chỉ dùng trong lời giải nào đi qua mạng. Sau khi nộp,
// công tắc showExplanationInExam tắt: vẫn không có; bật lên: đáp án + lời giải của MỌI câu trong lần
// nộp (kể cả câu bỏ trống) mới hiện. Làm cho cả quiz thường và đề thi PDF. Cần Supabase local có
// seed và migration tới 037 (E2E_SUPABASE=1). Quiz tạo bằng REST với quyền admin, xoá khi xong.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const API = (process.env.VITE_SUPABASE_URL ?? 'http://localhost:54321').replace(/\/$/, '');
const KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const PASSWORD = 'Matkhau123!';
const PUBLIC_SPACE = 'b0000000-0000-4000-8000-000000000001';
const SPACE_SLUG = 'triet-hoc';
const FILES_ORIGIN = 'https://stvfiles.daongochuy.qzz.io';

// Chuỗi canh gác: chỉ nằm trong đáp án / lời giải, không bao giờ trong đề hay phương án.
const S_EXPL = ['SVSECRETEXPLONE', 'SVSECRETEXPLTWO', 'SVSECRETEXPLTHREE'];
const S_ANSWER = 'SVSECRETANSWERTWO';

const STEMS = [
  'Câu LEAK một: chọn phương án',
  'Câu LEAK hai: điền câu trả lời',
  'Câu LEAK ba: chọn nhiều',
];
const OPTIONS = ['Phương án Alpha', 'Phương án Beta', 'Gamma', 'Delta', 'Epsilon'];
const PDF_NAME = 'de-thi.pdf';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,HEAD,POST,OPTIONS',
};
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

// ---- REST ----------------------------------------------------------------------------------

async function token(email: string): Promise<string> {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const { access_token } = (await res.json()) as { access_token: string };
  return access_token;
}

async function rest(path: string, init: RequestInit, bearer: string | null): Promise<unknown> {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY,
      authorization: `Bearer ${bearer ?? KEY}`,
      'content-type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path}: ${res.status} ${text}`);
  return text ? (JSON.parse(text) as unknown) : null;
}

const rpc = (fn: string, args: unknown, bearer: string | null) =>
  rest(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }, bearer);

const q = (
  number: number,
  type: 'single' | 'multiple' | 'short_text',
  stem: string,
  options: string[],
  answer: unknown,
  explanation: string,
  lock = false,
) => ({
  number,
  type,
  stem_md: stem,
  options: options.map((md, i) => ({ id: 'abcdefghij'[i], md })),
  answer,
  explanation_md: explanation,
  lock_options: lock,
  tags: [],
  difficulty: null,
  source_ref: null,
  flags: [],
});

interface Fixture {
  id: string;
  slug: string;
  admin: string;
  /** storage_path của ảnh chỉ dùng trong lời giải câu 1. */
  explPath: string;
  explName: string;
  stemName: string;
  stemPath: string;
}

/** Quiz chỉ thi trong không gian công khai của seed: 3 câu, ảnh đề + ảnh chỉ trong lời giải. */
async function createQuiz(
  tag: string,
  opts: { guests: boolean; paper: boolean },
): Promise<Fixture> {
  const admin = await token('admin@studyvault.test');
  const slug = `leak-${tag}-${Date.now()}`;
  const rows = (await rest(
    'items',
    {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({
        space_id: PUBLIC_SPACE,
        type: 'quiz',
        slug,
        title: opts.paper ? 'Đề PDF kín E2E' : 'Quiz kín E2E',
        status: 'published',
        sort_order: 9400,
      }),
    },
    admin,
  )) as { id: string }[];
  const id = rows[0]!.id;
  const stemName = `leak-stem-${tag}-${Date.now()}`;
  const explName = `leak-expl-${tag}-${Date.now()}`;
  const stemPath = `${PUBLIC_SPACE}/${id}/${stemName}.png`;
  const explPath = `${PUBLIC_SPACE}/${id}/${explName}.png`;
  for (const [name, path] of [
    [stemName, stemPath],
    [explName, explPath],
  ] as const) {
    await rpc(
      'register_asset',
      {
        p_space_id: PUBLIC_SPACE,
        p_asset: {
          name,
          storage_path: path,
          mime: 'image/png',
          size_bytes: PNG.length,
          item_id: id,
        },
      },
      admin,
    );
  }
  const letters = ['A', 'B', 'C', 'D'];
  const questions = opts.paper
    ? [
        q(1, 'single', 'Câu 1', letters, 'c', `${S_EXPL[0]} ![](asset:${explName})`, true),
        q(2, 'short_text', 'Câu 2', [], [S_ANSWER], S_EXPL[1]!, true),
        q(3, 'multiple', 'Câu 3', letters, ['a', 'd'], S_EXPL[2]!, true),
      ]
    : [
        q(
          1,
          'single',
          `${STEMS[0]} ![](asset:${stemName})`,
          OPTIONS.slice(0, 2),
          'b',
          `${S_EXPL[0]} ![](asset:${explName})`,
        ),
        q(2, 'short_text', STEMS[1]!, [], [S_ANSWER], S_EXPL[1]!),
        q(3, 'multiple', STEMS[2]!, OPTIONS.slice(2), ['a', 'c'], S_EXPL[2]!),
      ];
  await rpc(
    'import_quiz',
    {
      p_item_id: id,
      p_payload: {
        title: null,
        language: 'vi',
        sections: [{ key: 'p1', title: 'Phần 1', description: null, questions }],
      },
      p_mode: 'replace_all',
    },
    admin,
  );
  if (opts.paper) {
    const pdf = await fixturePdf();
    await rpc(
      'set_item_file',
      {
        p_item_id: id,
        p_file: {
          storage_path: `${PUBLIC_SPACE}/${id}/${PDF_NAME}`,
          mime: 'application/pdf',
          size_bytes: pdf.length,
          original_name: PDF_NAME,
          page_count: 1,
          allow_download: false,
        },
      },
      admin,
    );
  }
  await rpc(
    'save_quiz_settings',
    {
      p_item_id: id,
      p_settings: { modes: ['exam'], showExplanationInExam: false, examAccountsOnly: !opts.guests },
    },
    admin,
  );
  return { id, slug, admin, explPath, explName, stemName, stemPath };
}

let pdfBytes: Buffer | null = null;
async function fixturePdf(): Promise<Buffer> {
  if (pdfBytes) return pdfBytes;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([420, 300]);
  page.drawText('De thi E2E: Cau 1, Cau 2, Cau 3', { x: 30, y: 250, size: 16, font });
  pdfBytes = Buffer.from(await doc.save());
  return pdfBytes;
}

// ---- Mạng ----------------------------------------------------------------------------------

/**
 * Hàm files giả: quyết định ký theo đúng các RPC mà Edge Function `files` dùng
 * (readable_content_objects + readable_exam_assets khi có exam), trả URL trên FILES_ORIGIN; R2 giả
 * trả PNG / PDF. Stack test không có R2 nên hàm thật không ký được gì.
 */
async function fakeFiles(context: BrowserContext) {
  await context.route('**/functions/v1/files', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const auth = req.headers().authorization?.replace(/^Bearer /, '') ?? null;
    const body = req.postDataJSON() as {
      action?: string;
      paths?: string[];
      exam?: { session_id: string; secret?: string };
    };
    if (body.action !== 'sign-download' || !Array.isArray(body.paths)) {
      return route.fulfill({ status: 400, headers: CORS, json: { error: 'unknown_action' } });
    }
    const readable = new Set(
      (await rpc('readable_content_objects', { p_paths: body.paths }, auth)) as string[],
    );
    if (body.exam) {
      const unread = body.paths.filter((p) => !readable.has(p));
      if (unread.length > 0) {
        const extra = (await rpc(
          'readable_exam_assets',
          {
            p_session_id: body.exam.session_id,
            p_secret: body.exam.secret ?? null,
            p_paths: unread,
          },
          auth,
        ).catch(() => [])) as string[];
        for (const p of extra) readable.add(p);
      }
    }
    const urls = Object.fromEntries(
      [...readable].map((p) => [p, `${FILES_ORIGIN}/o/studyvault/content/${p}?X-Amz-E2E=1`]),
    );
    return route.fulfill({ status: 200, headers: CORS, json: { urls, expiresIn: 3600 } });
  });
  await context.route(`${FILES_ORIGIN}/**`, async (route) => {
    const url = route.request().url();
    if (url.includes('.pdf')) {
      const pdf = await fixturePdf();
      return route.fulfill({
        status: 200,
        headers: { ...CORS, 'content-type': 'application/pdf' },
        body: pdf,
      });
    }
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'image/png' },
      body: PNG,
    });
  });
}

interface Captured {
  url: string;
  body: string;
}

/** Ghi mọi phản hồi của API Supabase (kể cả hàm files giả). */
function record(page: Page) {
  const pending: Promise<void>[] = [];
  const all: Captured[] = [];
  page.on('response', (res) => {
    const url = res.url();
    if (!url.startsWith(API) && !url.includes('/functions/v1/')) return;
    pending.push(
      res
        .text()
        .then((body) => {
          all.push({ url, body });
        })
        .catch(() => undefined),
    );
  });
  return {
    async take(): Promise<Captured[]> {
      await Promise.all(pending.splice(0));
      return all.splice(0);
    },
  };
}

/** Những chỗ lộ đáp án trong các phản hồi: chuỗi canh gác, ảnh lời giải, khoá answer / ok. */
function leaks(captured: Captured[], fx: Fixture): string[] {
  const found: string[] = [];
  const needles = [...S_EXPL, S_ANSWER, fx.explName, fx.explPath];
  for (const c of captured) {
    const where = c.url.replace(API, '').split('?')[0];
    for (const n of needles) if (c.body.includes(n)) found.push(`${where}: chứa ${n}`);
    let json: unknown;
    try {
      json = JSON.parse(c.body);
    } catch {
      continue;
    }
    const walk = (v: unknown, path: string) => {
      if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${path}[${i}]`));
      if (!v || typeof v !== 'object') return;
      const o = v as Record<string, unknown>;
      for (const k of ['answer', 'explanation_md']) {
        if (k in o && o[k] !== null) found.push(`${where}: ${path}.${k} = ${JSON.stringify(o[k])}`);
      }
      if ('q' in o && 'ok' in o) found.push(`${where}: ${path}.ok (đúng / sai từng câu)`);
      for (const [k, x] of Object.entries(o)) walk(x, `${path}.${k}`);
    };
    walk(json, '$');
  }
  return found;
}

/** Chữ, ảnh, file PDF của đề có trong các phản hồi: trước khi bấm Bắt đầu phải rỗng (D-74). */
function paperIn(captured: Captured[], fx: Fixture): string[] {
  const needles = [...STEMS, ...OPTIONS, fx.stemName, PDF_NAME, 'stem_md', 'storage_path'];
  return captured.flatMap((c) =>
    needles
      .filter((n) => c.body.includes(n))
      .map((n) => `${c.url.replace(API, '').split('?')[0]}: chứa ${n}`),
  );
}

/** Mọi phản hồi từ lúc mở trang tới trước khi bấm Bắt đầu: có dữ liệu Thiết lập, không có đề. */
async function expectNoPaper(page: Page, net: ReturnType<typeof record>, fx: Fixture) {
  await page.waitForLoadState('networkidle');
  const setup = await net.take();
  expect(setup.some((c) => c.url.includes('/rpc/get_quiz_content'))).toBe(true);
  expect(paperIn(setup, fx), 'trước khi bấm Bắt đầu').toEqual([]);
  expect(leaks(setup, fx), 'trước khi bấm Bắt đầu').toEqual([]);
}

/** Các đường khác tới đề (gọi thẳng API, chưa có phiên thi) đều đóng (036). */
async function expectPathsClosed(fx: Fixture, bearer: string | null) {
  for (const [fn, args] of [
    ['get_quiz_content', { p_item_id: fx.id, p_mode: 'questions' }],
    ['get_quiz_content', { p_item_id: fx.id, p_mode: 'practice' }],
    ['get_quiz', { p_item_id: fx.id }],
  ] as const)
    await expect(rpc(fn, args, bearer), fn).rejects.toThrow(/forbidden/);
  for (const path of [
    `questions?quiz_id=eq.${fx.id}&select=id,stem_md,options`,
    `quiz_sections?quiz_id=eq.${fx.id}&select=id,description`,
    `item_files?item_id=eq.${fx.id}&select=storage_path`,
    `assets?item_id=eq.${fx.id}&select=storage_path`,
  ])
    expect(await rest(path, {}, bearer), path).toEqual([]);
  const paths = [fx.stemPath, fx.explPath, `${PUBLIC_SPACE}/${fx.id}/${PDF_NAME}`];
  expect(await rpc('readable_content_objects', { p_paths: paths }, bearer)).toEqual([]);
}

/** Phản hồi ký `path` của hàm files. Gọi trước thao tác gây ra nó. */
function signedFile(page: Page, path: string) {
  return page.waitForResponse(
    async (r) =>
      r.url().includes('/functions/v1/files') &&
      r.request().method() === 'POST' &&
      (await r.text().catch(() => '')).includes(path),
  );
}

async function login(page: Page, email: string) {
  await page.goto('/login?next=%2F');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Mật khẩu', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function submit(page: Page) {
  await page.getByRole('button', { name: 'Nộp bài' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click();
}

// ---- Quiz thường ----------------------------------------------------------------------------

async function answerQuiz(page: Page) {
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(`Câu ${i + 1}/3`)).toBeVisible();
    const textbox = page.getByRole('textbox', { name: 'Câu trả lời của bạn' });
    if (await page.getByText(STEMS[0]!).isVisible()) {
      await page.getByRole('radio', { name: 'Phương án Alpha' }).click();
    } else if (await textbox.isVisible()) {
      await textbox.fill('mot cau tra loi');
    }
    // Câu 3 (chọn nhiều) để trống.
    if (i < 2) await page.getByRole('button', { name: 'Câu tiếp' }).first().click();
  }
}

for (const who of ['guest', 'member'] as const) {
  test(`quét mạng quiz kín (${who}): trước khi nộp và sau khi nộp khi tắt không lộ; bật thì hiện đủ`, async ({
    page,
    context,
  }, info) => {
    const fx = await createQuiz(`${who}-${info.project.name}`, {
      guests: who === 'guest',
      paper: false,
    });
    try {
      await fakeFiles(context);
      if (who === 'member') await login(page, 'member@studyvault.test');
      else await fakeGuestNetwork(page);
      const net = record(page);

      await page.goto(`/s/${SPACE_SLUG}/${fx.slug}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quiz kín E2E');
      // Quiz chỉ thi: không có chế độ luyện tập.
      await expect(page.getByRole('radio', { name: 'Luyện tập' })).toHaveCount(0);
      await expectNoPaper(page, net, fx);
      const bearer = who === 'member' ? await token('member@studyvault.test') : null;
      await expectPathsClosed(fx, bearer);
      // Mất mạng thì không bắt đầu được, báo rõ.
      await context.setOffline(true);
      await page.getByRole('button', { name: 'Bắt đầu' }).click();
      await expect(
        page.getByText('Đang mất mạng nên chưa nhận được đề', { exact: false }),
      ).toBeVisible();
      await context.setOffline(false);
      const signed = signedFile(page, fx.stemPath);
      await page.getByRole('button', { name: 'Bắt đầu' }).click();
      await expect(page).toHaveURL(/view=play/);
      await answerQuiz(page);
      await signed;
      const before = await net.take();
      // Đề nằm ngay trong phản hồi start_exam, không gọi lần hai; ảnh đề ký được theo phiên.
      const start = before.find((c) => c.url.includes('/rpc/start_exam'))!;
      for (const s of [...STEMS, ...OPTIONS]) expect(start.body).toContain(s);
      expect(before.some((c) => c.url.includes('/rpc/get_exam_paper'))).toBe(false);
      expect(
        before.some((c) => c.url.includes('/functions/v1/files') && c.body.includes(fx.stemPath)),
      ).toBe(true);
      expect(leaks(before, fx), 'trước khi nộp').toEqual([]);

      await submit(page);
      await expect(page).toHaveURL(/view=result/);
      await expect(
        page.getByText('Người soạn chưa cho xem đáp án sau khi nộp', { exact: false }),
      ).toBeVisible();
      // Quiz chỉ thi không có kho đáp án (D-73): link tới kho về màn Thiết lập, không có nút.
      await page.goto(`/s/${SPACE_SLUG}/${fx.slug}?view=bank`);
      await expect(page).toHaveURL(/view=setup/);
      await expect(page.getByRole('button', { name: 'Bắt đầu' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Kho đáp án' })).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      const off = await net.take();
      expect(off.some((c) => c.url.includes('/rpc/submit_exam'))).toBe(true);
      expect(leaks(off, fx), 'sau khi nộp, công tắc tắt').toEqual([]);
      for (const s of [...S_EXPL, S_ANSWER]) await expect(page.getByText(s)).toHaveCount(0);

      // Ảnh lời giải: hàm files không ký trước khi bật công tắc (cùng RPC Edge Function dùng).
      // Ảnh đề: tài khoản đọc được vì đã có phiên; khách phải kèm bí mật phiên nên ở đây không có gì.
      expect(
        await rpc('readable_content_objects', { p_paths: [fx.explPath, fx.stemPath] }, bearer),
      ).toEqual(who === 'member' ? [fx.stemPath] : []);

      // Bật công tắc: xem lại hiện đáp án + lời giải của mọi câu của lần nộp, kể cả câu bỏ trống.
      await rpc(
        'save_quiz_settings',
        { p_item_id: fx.id, p_settings: { showExplanationInExam: true } },
        fx.admin,
      );
      await page.goto(`/s/${SPACE_SLUG}/${fx.slug}?view=review`);
      for (const s of S_EXPL) await expect(page.getByText(s).first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      const on = (await net.take()).map((c) => c.body).join('\n');
      for (const s of [...S_EXPL, S_ANSWER, fx.explPath])
        expect(on, `công tắc bật: ${s}`).toContain(s);
      // Xem lại bài đã nộp thì được, còn kho đáp án thì server không trả gì.
      if (bearer)
        expect(await rpc('my_revealed_answers', { p_quiz_id: fx.id }, bearer)).toEqual({
          reveal: false,
          answers: [],
          assets: [],
        });
    } finally {
      await purgeItem({ api: API, key: KEY, bearer: fx.admin }, fx.id);
    }
  });
}

test('quiz kín mặc định chỉ tài khoản: khách không bắt đầu được, không lộ gì', async ({
  page,
  context,
}, info) => {
  const fx = await createQuiz(`acc-${info.project.name}`, { guests: false, paper: false });
  try {
    // Mặc định (không lưu examAccountsOnly) cho quiz chỉ thi = chỉ tài khoản.
    await rpc(
      'save_quiz_settings',
      { p_item_id: fx.id, p_settings: { examAccountsOnly: null } },
      fx.admin,
    );
    await fakeFiles(context);
    const net = record(page);
    await page.goto(`/s/${SPACE_SLUG}/${fx.slug}`);
    await expect(
      page.getByText('Chỉ tài khoản đã đăng nhập mới thi được quiz này.', { exact: false }),
    ).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(leaks(await net.take(), fx)).toEqual([]);
    const content = (await rpc(
      'get_quiz_content',
      { p_item_id: fx.id, p_mode: 'setup' },
      null,
    )) as { questions: { id: string }[] };
    const ids = content.questions.map((x) => x.id);
    expect(ids).toHaveLength(3);
    await expect(
      rpc(
        'start_exam',
        {
          p_payload: {
            quiz_id: fx.id,
            secret: 'a'.repeat(64),
            question_ids: ids,
            time_limit_s: null,
            config: {},
          },
        },
        null,
      ),
    ).rejects.toThrow(/accounts_only/);
  } finally {
    await purgeItem({ api: API, key: KEY, bearer: fx.admin }, fx.id);
  }
});

// ---- Cố định thời gian (D-68) ----------------------------------------------------------------

test('cố định 1 phút: câu trả lời tự lưu, tải lại trang vẫn đúng giờ server, hết giờ tự nộp', async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const fx = await createQuiz(`fixed-${info.project.name}`, { guests: false, paper: false });
  try {
    await rpc(
      'save_quiz_settings',
      { p_item_id: fx.id, p_settings: { timeLocked: true, defaultTimeMin: 1 } },
      fx.admin,
    );
    await login(page, 'member@studyvault.test');
    await page.goto(`/s/${SPACE_SLUG}/${fx.slug}`);
    await expect(page.getByTestId('fixed-time')).toContainText('1 phút, cố định');
    await page.getByRole('button', { name: 'Bắt đầu' }).click();
    const timer = page.getByTestId('quiz-timer');
    await expect(timer).toHaveText(/^0?0:5\d$/);
    const saved = page.waitForResponse(
      (r) => r.url().includes('/rpc/submit_exam') && r.request().method() === 'POST',
    );
    await answerQuiz(page);
    expect(await (await saved).json()).toMatchObject({ final: false });

    // Vặn đồng hồ của phiên trên máy: tải lại trang vẫn lấy giờ còn lại của server.
    await page.evaluate((id) => {
      const key = `sv:quiz:${id}`;
      const raw = JSON.parse(localStorage.getItem(key)!);
      raw.session.startedAt += 40_000;
      localStorage.setItem(key, JSON.stringify(raw));
      // Máy không còn giữ đề: phải lấy lại đề của đúng phiên từ server.
      localStorage.removeItem(`${key}:paper`);
    }, fx.id);
    const paper = page.waitForResponse((r) => r.url().includes('/rpc/get_exam_paper'));
    await page.reload();
    expect((await paper).status()).toBe(200);
    await expect(timer).toHaveText(/^0?0:[0-5]\d$/);

    // Không bấm gì: hết giờ thì tự nộp và có điểm.
    await expect(page.getByRole('heading', { name: 'Kết quả' })).toBeVisible({ timeout: 80_000 });
    await expect(page.getByText('Hết giờ, đã tự nộp')).toBeVisible();
    await expect(page.getByText('Bạn trả lời đúng 0/3 câu.')).toBeVisible();
  } finally {
    await purgeItem({ api: API, key: KEY, bearer: fx.admin }, fx.id);
  }
});

// ---- Đề thi PDF -----------------------------------------------------------------------------

for (const who of ['guest', 'member'] as const) {
  test(`quét mạng đề thi PDF (${who}): phiếu trả lời không lộ đáp án; bật công tắc thì hiện`, async ({
    page,
    context,
  }, info) => {
    const fx = await createQuiz(`pdf-${who}-${info.project.name}`, {
      guests: who === 'guest',
      paper: true,
    });
    try {
      await fakeFiles(context);
      if (who === 'member') await login(page, 'member@studyvault.test');
      else await fakeGuestNetwork(page);
      const net = record(page);
      await page.goto(`/s/${SPACE_SLUG}/${fx.slug}`);
      await expect(page.getByRole('button', { name: 'Bắt đầu thi' })).toBeVisible();
      await expectNoPaper(page, net, fx);
      await expectPathsClosed(fx, who === 'member' ? await token('member@studyvault.test') : null);
      const signed = signedFile(page, PDF_NAME);
      await page.getByRole('button', { name: 'Bắt đầu thi' }).click();
      // Màn hẹp: đề và phiếu là hai ngăn, chuyển sang phiếu.
      const sheetPane = page.getByRole('button', { name: /^Phiếu trả lời/ });
      if (info.project.name === 'mobile') await sheetPane.click();
      const sheet = page.getByRole('radiogroup', { name: 'Câu 1' });
      await sheet.getByRole('radio').first().click();
      await page.getByRole('textbox', { name: 'Câu 2: câu trả lời' }).fill('khong biet');
      // Câu 3 để trống. Chưa nộp: không ô nào được đánh dấu là đáp án đúng.
      await expect(page.locator('[data-correct="true"]')).toHaveCount(0);
      await signed;
      const before = await net.take();
      expect(before.some((c) => c.url.includes('/rpc/start_exam'))).toBe(true);
      // File đề chỉ được ký sau khi bắt đầu.
      expect(
        before.some((c) => c.url.includes('/functions/v1/files') && c.body.includes(PDF_NAME)),
      ).toBe(true);
      expect(leaks(before, fx), 'trước khi nộp').toEqual([]);

      await submit(page);
      await expect(
        page.getByText('Người soạn chưa cho xem đáp án sau khi nộp', { exact: false }).first(),
      ).toBeVisible();
      await page.waitForLoadState('networkidle');
      const off = await net.take();
      expect(off.some((c) => c.url.includes('/rpc/submit_exam'))).toBe(true);
      expect(leaks(off, fx), 'sau khi nộp, công tắc tắt').toEqual([]);
      await expect(page.locator('[data-correct="true"]')).toHaveCount(0);

      await rpc(
        'save_quiz_settings',
        { p_item_id: fx.id, p_settings: { showExplanationInExam: true } },
        fx.admin,
      );
      await page.reload();
      await page.waitForLoadState('networkidle');
      const on = (await net.take()).map((c) => c.body).join('\n');
      for (const s of [...S_EXPL, S_ANSWER]) expect(on, `công tắc bật: ${s}`).toContain(s);
    } finally {
      await purgeItem({ api: API, key: KEY, bearer: fx.admin }, fx.id);
    }
  });
}

// ---- Bài đã nộp (037, D-75) -------------------------------------------------------------------

/** Tài khoản làm và nộp một bài thẳng qua API (như trên máy khác); trả mã phiên. */
async function submitByApi(fx: Fixture, bearer: string): Promise<string> {
  const content = (await rpc(
    'get_quiz_content',
    { p_item_id: fx.id, p_mode: 'setup' },
    bearer,
  )) as { questions: { id: string; number: number }[] };
  const ids = content.questions.sort((a, b) => a.number - b.number).map((x) => x.id);
  const { session_id } = (await rpc(
    'start_exam',
    {
      p_payload: {
        quiz_id: fx.id,
        client_id: crypto.randomUUID(),
        question_ids: ids,
        time_limit_s: null,
        config: { mode: 'exam' },
      },
    },
    bearer,
  )) as { session_id: string };
  await rpc(
    'submit_exam',
    {
      p_payload: {
        session_id,
        final: true,
        answers: [
          { q: ids[0], c: 'a' },
          { q: ids[1], c: S_ANSWER },
          { q: ids[2], c: null },
        ],
        duration_s: 65,
      },
    },
    bearer,
  );
  return session_id;
}

for (const paper of [false, true]) {
  test(`bài đã nộp (${paper ? 'đề PDF' : 'quiz thường'}): mở lại trên máy khác, đáp án theo công tắc, người khác không mở được`, async ({
    page,
    context,
    browser,
  }, info) => {
    const fx = await createQuiz(`past-${paper ? 'pdf' : 'text'}-${info.project.name}`, {
      guests: false,
      paper,
    });
    try {
      const old = await submitByApi(fx, await token('member@studyvault.test'));
      await fakeFiles(context);
      await login(page, 'member@studyvault.test');
      const net = record(page);
      const url = `/s/${SPACE_SLUG}/${fx.slug}`;
      await page.goto(url);
      await page.getByRole('link', { name: 'Bài đã nộp (1)' }).click();
      const row = page.locator(`a[href*="exam=${old}"]`);
      await expect(row).toContainText('1/3 đúng');
      await page.waitForLoadState('networkidle');
      // Danh sách chỉ có điểm: chưa mở bài thì chưa có chữ nào của đề.
      const listed = await net.take();
      expect(paperIn(listed, fx)).toEqual([]);
      expect(leaks(listed, fx)).toEqual([]);

      const signed = signedFile(page, paper ? PDF_NAME : fx.stemPath);
      await row.click();
      await expect(page.getByTestId('past-exam-score')).toContainText('Bạn trả lời đúng 1/3 câu.');
      await expect(page.getByTestId('quiz-explanations-hidden')).toBeVisible();
      if (paper) {
        await expect(page.getByRole('radiogroup', { name: 'Câu 1' })).toBeVisible();
        await expect(page.locator('[data-correct="true"]')).toHaveCount(0);
      } else {
        await expect(page.getByText(STEMS[0]!)).toBeVisible();
      }
      await signed;
      await page.waitForLoadState('networkidle');
      // Câu trả lời của người học trùng đáp án câu 2 nên S_ANSWER được phép có; lời giải thì không.
      expect(leaks(await net.take(), fx).filter((l) => !l.includes(S_ANSWER))).toEqual([]);

      await page.goto('/me');
      await expect(page.locator(`a[href*="exam=${old}"]`)).toContainText(
        paper ? 'Đề PDF kín E2E' : 'Quiz kín E2E',
      );
      // Mở từ /me thì nút quay lại đưa về /me, không phải không gian.
      await page.locator(`a[href*="exam=${old}"]`).click();
      await expect(page.getByTestId('past-exam-score')).toBeVisible();
      await page.getByRole('navigation', { name: 'Đường dẫn' }).getByRole('link').click();
      await expect(page).toHaveURL(/\/me$/);

      await rpc(
        'save_quiz_settings',
        { p_item_id: fx.id, p_settings: { showExplanationInExam: true } },
        fx.admin,
      );
      await page.goto(`${url}?view=history&exam=${old}`);
      if (paper) {
        await expect(page.locator('[data-correct="true"]').first()).toBeVisible();
      } else {
        for (const s of S_EXPL) await expect(page.getByText(s).first()).toBeVisible();
      }

      const other = await browser.newContext();
      try {
        const page2 = await other.newPage();
        await login(page2, 'admin@studyvault.test');
        await page2.goto(`${url}?view=history&exam=${old}`);
        await expect(page2.getByText('Không tìm thấy bài này')).toBeVisible();
      } finally {
        await other.close();
      }
    } finally {
      await purgeItem({ api: API, key: KEY, bearer: fx.admin }, fx.id);
    }
  });
}
