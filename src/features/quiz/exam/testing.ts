// Server chấm thi giả cho test (start_exam / submit_exam / get_exam_review / my_revealed_answers của
// 023_exam_grading, get_exam_paper của 035, my_exam_history của 037): chấm bằng engine trên máy theo đáp án của quiz, công tắc đọc lúc trả kết quả.
// Chỉ test import file này.
import { grade, type Choice } from '../engine';
import { fixedTimeMin } from '../setup';
import { toSetupContent } from '../../../api/quizSchemas';
import { toSheet, type PlayerQuiz, type QuizData } from '../types';

export type FakeRpcResult = {
  data: unknown;
  error: { code?: string; message: string; details?: string | null } | null;
};

interface FakeExamSession {
  questionIds: string[];
  answers: Map<string, Choice | null>;
  secret: string | null;
  owner: 'account' | 'guest';
  submittedAt: string | null;
  unverified: boolean;
  /** Quiz cố định thời gian lúc mở phiên (030). */
  strict: boolean;
  autoSubmitted: boolean;
  startedAt: number;
  /** epoch ms; test sửa để giả giờ server khác giờ máy / quá hạn. null = không giới hạn. */
  deadlineAt: number | null;
  limitS: number | null;
}

export interface FakeExamServer {
  calls: { fn: string; args: Record<string, unknown> }[];
  sessions: Map<string, FakeExamSession>;
  /**
   * Chặn một lời gọi trước khi xử lý: trả kết quả (thường là lỗi) để dùng thay, null để xử lý bình
   * thường.
   */
  intercept: ((fn: string, args: Record<string, unknown>) => FakeRpcResult | null) | null;
  /** Xử lý lời gọi thuộc phần thi; không phải RPC thi thì null. */
  handle(fn: string, args: Record<string, unknown>): FakeRpcResult | null;
}

export const NETWORK_ERROR: FakeRpcResult = {
  data: null,
  error: { message: 'TypeError: Failed to fetch' },
};

export function rpcError(message: string, details: string | null = null): FakeRpcResult {
  return { data: null, error: { code: 'P0001', message, details } };
}

export function forbiddenError(details: string): FakeRpcResult {
  return { data: null, error: { code: '42501', message: 'forbidden', details } };
}

const EXAM_RPCS = new Set([
  'start_exam',
  'submit_exam',
  'exam_state',
  'get_exam_paper',
  'get_exam_review',
  'my_revealed_answers',
  'my_exam_history',
]);

/** get_quiz_content `setup` (035): quiz chỉ thi chưa giao đề. */
export function setupSheet(quiz: QuizData): PlayerQuiz {
  return toSetupContent({
    ...quiz,
    has_paper: Boolean(quiz.paper),
    paper_pages: quiz.paper?.page_count ?? null,
  });
}

/** exam_paper_json (035): đề của các câu trong phiên, không đáp án. */
function paperOf(quiz: QuizData, questionIds: readonly string[]) {
  const sheet = toSheet(quiz);
  return {
    ...sheet,
    questions: sheet.questions.filter((q) => questionIds.includes(q.id)),
    assets: quiz.assets ?? [],
    paper: quiz.paper ?? null,
  };
}

/** exam_limits().strict_grace_s */
const STRICT_GRACE_MS = 60_000;

export function createFakeExamServer(getQuiz: () => QuizData): FakeExamServer {
  let seq = 0;

  function result(id: string, s: FakeExamSession, replayed: boolean) {
    const quiz = getQuiz();
    const byId = new Map(quiz.questions.map((q) => [q.id, q]));
    const reveal = quiz.settings.showExplanationInExam;
    const per = new Map<string, { correct: number; wrong: number; blank: number; total: number }>();
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    const results = s.questionIds.map((q) => {
      const question = byId.get(q)!;
      const c = s.answers.get(q) ?? null;
      const r = grade(question, c);
      const sec = per.get(question.section_id) ?? { correct: 0, wrong: 0, blank: 0, total: 0 };
      sec.total++;
      sec[r]++;
      per.set(question.section_id, sec);
      if (r === 'correct') correct++;
      else if (r === 'wrong') wrong++;
      else blank++;
      return reveal
        ? {
            q,
            c,
            ok: r === 'blank' ? null : r === 'correct',
            answer: question.answer,
            explanation_md: question.explanation_md,
          }
        : { q, c };
    });
    const total = s.questionIds.length;
    return {
      session_id: id,
      quiz_id: quiz.item_id,
      attempt_id: null,
      final: true,
      replayed,
      submitted_at: s.submittedAt!,
      late: false,
      time_unverified: s.unverified,
      auto_submitted: s.autoSubmitted,
      duration_s: 30,
      correct,
      wrong,
      blank,
      total,
      score_pct: total === 0 ? 0 : Math.round((correct * 1000) / total) / 10,
      reveal,
      results,
      per_section: [...per].map(([section_id, v]) => ({ section_id, ...v })),
      assets: [],
    };
  }

  function create(payload: Record<string, unknown>, unverified: boolean): string {
    const id = `exam-session-${++seq}`;
    const fixed = fixedTimeMin(getQuiz().settings);
    const limitS = fixed !== null ? fixed * 60 : ((payload.time_limit_s as number | null) ?? null);
    const startedAt = Date.now();
    server.sessions.set(id, {
      questionIds: [...(payload.question_ids as string[])],
      answers: new Map(),
      secret: (payload.secret as string | undefined) ?? null,
      owner: payload.secret ? 'guest' : 'account',
      submittedAt: null,
      unverified,
      strict: fixed !== null,
      autoSubmitted: false,
      startedAt,
      deadlineAt: limitS === null ? null : startedAt + limitS * 1000,
      limitS,
    });
    return id;
  }

  function find(payload: Record<string, unknown>): string | null {
    const secret = payload.secret as string | undefined;
    if (!secret) return null;
    for (const [id, s] of server.sessions) if (s.secret === secret) return id;
    return null;
  }

  const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

  const server: FakeExamServer = {
    calls: [],
    sessions: new Map(),
    intercept: null,
    handle(fn, args) {
      if (!EXAM_RPCS.has(fn)) return null;
      server.calls.push({ fn, args });
      const blocked = server.intercept?.(fn, args);
      if (blocked) return blocked;
      const now = new Date().toISOString();
      switch (fn) {
        case 'start_exam': {
          const payload = args.p_payload as Record<string, unknown>;
          if (
            !find(payload) &&
            fixedTimeMin(getQuiz().settings) !== null &&
            payload.strict !== true
          )
            return forbiddenError('exam_server_only');
          const id = find(payload) ?? create(payload, false);
          const s = server.sessions.get(id)!;
          return {
            data: {
              session_id: id,
              started_at: iso(s.startedAt),
              deadline_at: iso(s.deadlineAt),
              server_now: now,
              question_ids: s.questionIds,
              quiz_id: getQuiz().item_id,
              time_limit_s: s.limitS,
              strict: s.strict,
              submitted: s.submittedAt !== null,
              ...(payload.paper === true ? { content: paperOf(getQuiz(), s.questionIds) } : {}),
            },
            error: null,
          };
        }
        case 'submit_exam': {
          const payload = args.p_payload as Record<string, unknown>;
          let id = (payload.session_id as string | undefined) ?? find(payload);
          if (id && !server.sessions.has(id)) return rpcError('not_found');
          if (!id && fixedTimeMin(getQuiz().settings) !== null)
            return forbiddenError('online_start_required');
          id ??= create(payload, true);
          const s = server.sessions.get(id)!;
          if (s.submittedAt !== null) return { data: result(id, s, true), error: null };
          if (s.strict && s.deadlineAt !== null && Date.now() > s.deadlineAt + STRICT_GRACE_MS) {
            s.submittedAt = iso(s.deadlineAt);
            s.autoSubmitted = true;
            return { data: result(id, s, false), error: null };
          }
          for (const a of payload.answers as { q: string; c: Choice | null }[])
            s.answers.set(a.q, a.c);
          if (payload.final !== true)
            return { data: { session_id: id, final: false, saved: s.answers.size }, error: null };
          s.submittedAt = now;
          return { data: result(id, s, false), error: null };
        }
        case 'get_exam_paper':
        case 'exam_state': {
          const id = args.p_session_id as string;
          const s = server.sessions.get(id);
          if (!s || (s.owner === 'guest' && s.secret !== args.p_secret))
            return rpcError('not_found');
          return {
            data: {
              session_id: id,
              started_at: iso(s.startedAt),
              deadline_at: iso(s.deadlineAt),
              time_limit_s: s.limitS,
              server_now: now,
              strict: s.strict,
              submitted: s.submittedAt !== null,
              ...(fn === 'get_exam_paper' ? { content: paperOf(getQuiz(), s.questionIds) } : {}),
            },
            error: null,
          };
        }
        case 'get_exam_review': {
          const id = args.p_session_id as string;
          const s = server.sessions.get(id);
          if (!s || (s.owner === 'guest' && s.secret !== args.p_secret))
            return rpcError('not_found');
          if (s.submittedAt === null) return rpcError('not_submitted');
          return { data: result(id, s, true), error: null };
        }
        case 'my_exam_history': {
          // 037: bài đã nộp của tài khoản, mới nộp trước.
          const sessions = [...server.sessions]
            .filter(([, s]) => s.owner === 'account' && s.submittedAt !== null)
            .map(([id, s]) => {
              const { results: _r, per_section: _p, assets: _a, ...row } = result(id, s, true);
              return {
                ...row,
                item_slug: 'de',
                title: 'Đề',
                space_slug: 'thpt',
                space_title: 'THPT',
              };
            })
            .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
          return { data: { total: sessions.length, sessions }, error: null };
        }
        default: {
          // my_revealed_answers: câu đã có trong một lần nộp của tài khoản, khi công tắc bật; quiz
          // chỉ thi luôn rỗng (034).
          const quiz = getQuiz();
          const reveal =
            quiz.settings.showExplanationInExam && quiz.settings.modes.includes('practice');
          const seen = new Set<string>();
          for (const s of server.sessions.values())
            if (s.owner === 'account' && s.submittedAt !== null)
              for (const q of s.questionIds) seen.add(q);
          const answers = reveal
            ? quiz.questions
                .filter((q) => seen.has(q.id))
                .map((q) => ({ q: q.id, answer: q.answer, explanation_md: q.explanation_md }))
            : [];
          return { data: { reveal, answers, assets: [] }, error: null };
        }
      }
    },
  };
  return server;
}
