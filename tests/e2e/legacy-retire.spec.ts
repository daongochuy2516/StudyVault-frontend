import { expect, test } from '@playwright/test';
import { purgeItem } from './support/trash';

// Batch E bước 2 (026_legacy_answer_retire, P6-33, D-51): RPC đáp án cũ không còn mở cho người học.
// Gọi thẳng REST như một tab cũ / một người tò mò: get_quiz trả answer / explanation_md null cho khách
// và thành viên (admin vẫn đủ); export_quiz → 42501; get_embedded_questions không kèm đáp án kể cả với
// admin; submit_attempt mode exam → 42501 detail exam_server_only. Chỉ chạy khi stack test đã có 026
// (E2E_SUPABASE=1 và E2E_STEP2=1). Không ghi lượt làm nào (lượt thi bị từ chối trước khi ghi).
test.skip(
  !process.env.E2E_SUPABASE || !process.env.E2E_STEP2,
  'Cần Supabase local có seed và migration 026 (E2E_SUPABASE=1, E2E_STEP2=1)',
);

const API = (process.env.VITE_SUPABASE_URL ?? 'http://localhost:54321').replace(/\/$/, '');
const KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const PASSWORD = 'Matkhau123!';
/** Không gian công khai đã xuất bản (seed), có quiz `trac-nghiem` cho cả luyện tập lẫn thi. */
const PUBLIC_SPACE = 'b0000000-0000-4000-8000-000000000001';
const QUIZ_SLUG = 'trac-nghiem';

interface Reply {
  status: number;
  body: unknown;
}

interface QuizQuestionRow {
  id: string;
  answer: unknown;
  explanation_md: unknown;
}

async function token(email: string): Promise<string> {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const { access_token } = (await res.json()) as { access_token: string };
  return access_token;
}

async function call(path: string, init: RequestInit, bearer: string | null): Promise<Reply> {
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
  return { status: res.status, body: text ? (JSON.parse(text) as unknown) : null };
}

const rpc = (fn: string, args: unknown, bearer: string | null) =>
  call(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }, bearer);

async function quizId(): Promise<string> {
  const { body } = await call(
    `items?select=id&slug=eq.${QUIZ_SLUG}&space_id=eq.${PUBLIC_SPACE}`,
    { method: 'GET' },
    null,
  );
  const rows = body as { id: string }[];
  expect(rows).toHaveLength(1);
  return rows[0]!.id;
}

/** Câu còn đáp án hoặc lời giải trong một mảng câu. */
function leaked(rows: QuizQuestionRow[]): QuizQuestionRow[] {
  return rows.filter((q) => q.answer !== null || q.explanation_md !== null);
}

test.beforeEach(() => {
  test.skip(test.info().project.name === 'mobile', 'Chỉ gọi API, một project là đủ');
});

test('get_quiz / export_quiz: khách và thành viên không đọc được đáp án; admin vẫn đủ', async () => {
  const id = await quizId();
  const member = await token('member@studyvault.test');
  const admin = await token('admin@studyvault.test');

  for (const [who, bearer] of [
    ['khách', null],
    ['thành viên', member],
  ] as const) {
    const quiz = await rpc('get_quiz', { p_item_id: id }, bearer);
    expect(quiz.status, `get_quiz (${who})`).toBe(200);
    const questions = (quiz.body as { questions: QuizQuestionRow[] }).questions;
    expect(questions.length, `get_quiz (${who}) vẫn có đề`).toBeGreaterThan(0);
    expect(leaked(questions), `get_quiz (${who})`).toEqual([]);

    const exported = await rpc('export_quiz', { p_item_id: id }, bearer);
    expect([401, 403], `export_quiz (${who})`).toContain(exported.status);
    expect((exported.body as { code: string }).code).toBe('42501');
  }

  const full = await rpc('get_quiz', { p_item_id: id }, admin);
  expect(full.status).toBe(200);
  const questions = (full.body as { questions: QuizQuestionRow[] }).questions;
  expect(leaked(questions)).toHaveLength(questions.length);
  const exported = await rpc('export_quiz', { p_item_id: id }, admin);
  expect(exported.status).toBe(200);
  expect(exported.body).toMatchObject({ format: 'studyvault.quiz', version: 1 });
});

test('get_embedded_questions: câu nhúng không kèm đáp án / lời giải, kể cả với admin', async () => {
  const info = test.info();
  const admin = await token('admin@studyvault.test');
  const member = await token('member@studyvault.test');
  const created = await call(
    'items',
    {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({
        space_id: PUBLIC_SPACE,
        type: 'lesson',
        slug: `legacy-retire-${info.project.name}-${Date.now()}`,
        title: 'Bài nhúng E2E bước 2',
        status: 'published',
        sort_order: 9300,
      }),
    },
    admin,
  );
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const lessonId = (created.body as { id: string }[])[0]!.id;
  try {
    const refs = [1, 2, 3].map((number) => ({ item: QUIZ_SLUG, section: 'p1', number }));
    for (const [who, bearer] of [
      ['khách', null],
      ['thành viên', member],
      ['admin', admin],
    ] as const) {
      const res = await rpc(
        'get_embedded_questions',
        { p_lesson_item_id: lessonId, p_refs: refs },
        bearer,
      );
      expect(res.status, `get_embedded_questions (${who})`).toBe(200);
      const rows = (res.body as (QuizQuestionRow & { missing?: boolean })[]).filter(
        (r) => !r.missing,
      );
      expect(rows.length, `get_embedded_questions (${who}) tìm thấy câu`).toBeGreaterThan(0);
      expect(leaked(rows), `get_embedded_questions (${who})`).toEqual([]);
    }
  } finally {
    await purgeItem({ api: API, key: KEY, bearer: admin }, lessonId);
  }
});

test('submit_attempt mode exam của người học: forbidden exam_server_only, không ghi lượt', async () => {
  const id = await quizId();
  const member = await token('member@studyvault.test');
  const quiz = await rpc('get_quiz', { p_item_id: id }, member);
  const first = (quiz.body as { questions: QuizQuestionRow[] }).questions[0]!;
  const clientId = crypto.randomUUID();
  const res = await rpc(
    'submit_attempt',
    {
      p_payload: {
        quiz_id: id,
        client_id: clientId,
        mode: 'exam',
        final: true,
        answers: [{ q: first.id, c: 'a' }],
      },
    },
    member,
  );
  expect(res.status).toBe(403);
  expect(res.body).toMatchObject({ code: '42501', details: 'exam_server_only' });
  // Khách thì không gọi được submit_attempt (chỉ tài khoản).
  const guest = await rpc(
    'submit_attempt',
    {
      p_payload: {
        quiz_id: id,
        client_id: clientId,
        mode: 'exam',
        answers: [{ q: first.id, c: 'a' }],
      },
    },
    null,
  );
  expect([401, 403, 404]).toContain(guest.status);
});
