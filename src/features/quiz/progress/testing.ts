// Server giả của các RPC tiến độ (010_progress) cho test (không dùng trong app). Bám hợp đồng:
// chấm lại bằng engine grade(), idempotent theo client_id, câu ghi một lần mỗi lượt, câu trống
// không đụng thống kê, "câu sai còn lại" = wrong > 0 và last_ok = false.
import { grade, orderedQuestions, scorePercent, type Choice } from '../engine';
import { createFakeExamServer, type FakeExamServer } from '../exam/testing';
import type { QuizData } from '../types';

interface StoredAnswer {
  q: string;
  c: Choice | null;
  ok: boolean | null;
  f: boolean;
}

interface FakeAttempt {
  quizId: string;
  mode: string;
  answers: StoredAnswer[];
  finished: boolean;
  id: string;
}

interface FakeStat {
  seen: number;
  correct: number;
  wrong: number;
  lastOk: boolean | null;
  flagged: boolean;
}

type RpcResult = {
  data: unknown;
  error: { code?: string; message: string; details?: string | null } | null;
};

export interface FakeProgressServer {
  /** Thay cho db() của src/api/client. */
  client: { rpc: (fn: string, args: Record<string, unknown>) => Promise<RpcResult> };
  attempts: Map<string, FakeAttempt>;
  stats: Map<string, FakeStat>;
  /** true: mọi lời gọi trả lỗi mạng (như fetch thất bại). */
  offline: boolean;
  /** Khác null: submit_attempt bị server từ chối hẳn với lỗi này (vd. too_large). */
  rejectSubmit: { code: string; message: string } | null;
  /**
   * 026 (P6-33): submit_attempt mode `exam` chỉ còn cho người sửa được quiz; người học nhận
   * `forbidden` detail `exam_server_only` (mọi bài thi qua start_exam / submit_exam). Mặc định false
   * (người học) để test nào lỡ nộp bài thi qua submit_attempt đều hỏng; test hợp đồng đóng vai người
   * sửa được thì bật true.
   */
  examAttemptAllowed: boolean;
  /** Độ trễ (ms) theo lời gọi; server xử lý lúc hết trễ (thứ tự xử lý = thứ tự hết trễ). */
  latency: ((fn: string, args: Record<string, unknown>) => number) | null;
  calls: { fn: string; args: Record<string, unknown> }[];
  /** Id câu đến hạn mà my_due_questions trả (mặc định rỗng). */
  due: string[];
  /** Ghi đè một phần kết quả my_review_status (mặc định next_due_at null). */
  review: { due?: number; scheduled?: number; next_due_at: string | null };
  /** Phần thi chấm trên máy chủ (start_exam / submit_exam…). */
  exam: FakeExamServer;
}

export function createFakeProgressServer(quiz: QuizData): FakeProgressServer {
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));
  const order = orderedQuestions(quiz).map((q) => q.id);
  let seq = 0;

  const server: FakeProgressServer = {
    attempts: new Map(),
    stats: new Map(),
    offline: false,
    rejectSubmit: null,
    examAttemptAllowed: false,
    latency: null,
    calls: [],
    due: [],
    review: { next_due_at: null },
    exam: createFakeExamServer(() => quiz),
    client: {
      rpc: (fn, args) => {
        const ms = server.latency?.(fn, args) ?? 0;
        if (ms <= 0) return Promise.resolve(handle(fn, args));
        return new Promise((resolve) => setTimeout(() => resolve(handle(fn, args)), ms));
      },
    },
  };

  function stat(q: string): FakeStat {
    let s = server.stats.get(q);
    if (!s) {
      s = { seen: 0, correct: 0, wrong: 0, lastOk: null, flagged: false };
      server.stats.set(q, s);
    }
    return s;
  }

  function counts(answers: StoredAnswer[]) {
    const correct = answers.filter((a) => a.ok === true).length;
    const wrong = answers.filter((a) => a.ok === false).length;
    const total = answers.length;
    return { correct, wrong, blank: total - correct - wrong, total };
  }

  function result(a: FakeAttempt, thisCall: string[], replayed: boolean) {
    const c = counts(a.answers);
    const stored = new Map(a.answers.map((x) => [x.q, x]));
    return {
      attempt_id: a.id,
      final: a.finished,
      replayed,
      ...c,
      score_pct: scorePercent(c.correct, c.total),
      results: thisCall.map((q) => ({ q, ok: stored.get(q)?.ok ?? null })),
    };
  }

  function submit(p: Record<string, unknown>): RpcResult {
    const quizId = p.quiz_id as string;
    const clientId = p.client_id as string;
    const mode = p.mode as string;
    const final = p.final !== false;
    if (mode === 'exam' && !server.examAttemptAllowed)
      return {
        data: null,
        error: { code: '42501', message: 'forbidden', details: 'exam_server_only' },
      };
    if (quizId !== quiz.item_id)
      return { data: null, error: { code: 'P0001', message: 'not_found' } };
    let a = server.attempts.get(clientId);
    if (!a) {
      a = { quizId, mode, answers: [], finished: false, id: `attempt-${++seq}` };
      server.attempts.set(clientId, a);
    }
    if (a.quizId !== quizId || a.mode !== mode) {
      return { data: null, error: { code: '22023', message: 'invalid_input' } };
    }
    const answers = (p.answers as { q: string; c: Choice | null; f?: boolean }[]).filter((x) =>
      byId.has(x.q),
    );
    const ids = answers.map((x) => x.q);
    if (a.finished) return { data: result(a, ids, true), error: null };
    const stored = new Map(a.answers.map((x) => [x.q, x]));
    const merged: StoredAnswer[] = [];
    for (const x of answers) {
      const old = stored.get(x.q);
      if (old) {
        merged.push(old);
        continue;
      }
      const r = grade(byId.get(x.q)!, x.c);
      const ok = r === 'blank' ? null : r === 'correct';
      if (ok !== null) {
        const s = stat(x.q);
        s.seen++;
        if (ok) s.correct++;
        else s.wrong++;
        s.lastOk = ok;
      }
      merged.push({ q: x.q, c: x.c, ok, f: x.f ?? false });
    }
    const inCall = new Set(ids);
    a.answers = [...merged, ...a.answers.filter((x) => !inCall.has(x.q))];
    // Nộp mà không có câu nào được chấm: không thành lượt đã nộp (giống server).
    if (final && a.answers.length > 0) a.finished = true;
    return { data: result(a, ids, false), error: null };
  }

  function summary(): unknown {
    const finished = [...server.attempts.values()].filter((a) => a.finished);
    const scores = finished.map((a) => {
      const c = counts(a.answers);
      return { a, c, pct: scorePercent(c.correct, c.total) };
    });
    const last = scores.at(-1);
    return {
      quiz_id: quiz.item_id,
      attempts: finished.length,
      best_score_pct: scores.length > 0 ? Math.max(...scores.map((s) => s.pct)) : null,
      last: last
        ? {
            attempt_id: last.a.id,
            mode: last.a.mode,
            ...last.c,
            score_pct: last.pct,
            finished_at: '2026-01-01T00:00:00Z',
          }
        : null,
      seen_count: [...server.stats.values()].filter((s) => s.seen > 0).length,
      wrong_ids: order.filter((q) => {
        const s = server.stats.get(q);
        return s !== undefined && s.wrong > 0 && s.lastOk === false;
      }),
      flagged_ids: order.filter((q) => server.stats.get(q)?.flagged === true),
    };
  }

  function handle(fn: string, args: Record<string, unknown>): RpcResult {
    server.calls.push({ fn, args });
    if (server.offline) return { data: null, error: { message: 'TypeError: Failed to fetch' } };
    const exam = server.exam.handle(fn, args);
    if (exam) return exam;
    switch (fn) {
      case 'submit_attempt':
        if (server.rejectSubmit) return { data: null, error: server.rejectSubmit };
        return submit(args.p_payload as Record<string, unknown>);
      case 'my_quiz_summary':
        return { data: summary(), error: null };
      case 'my_wrong_questions':
        return { data: (summary() as { wrong_ids: string[] }).wrong_ids, error: null };
      case 'toggle_flag': {
        const q = args.p_question_id as string;
        if (!byId.has(q)) return { data: null, error: { code: 'P0001', message: 'not_found' } };
        const s = stat(q);
        const want = args.p_flagged;
        s.flagged = typeof want === 'boolean' ? want : !s.flagged;
        return { data: s.flagged, error: null };
      }
      // Ôn tập ngắt quãng (013_srs): server giả không xếp lịch; test đặt sẵn qua `due` / `review`.
      case 'my_due_questions':
        return { data: [...server.due], error: null };
      case 'my_review_status':
        return {
          data: {
            quiz_id: quiz.item_id,
            due: server.due.length,
            scheduled: server.due.length,
            ...server.review,
          },
          error: null,
        };
      case 'reset_my_wrong': {
        let n = 0;
        for (const s of server.stats.values()) {
          if (s.lastOk === false) {
            s.lastOk = null;
            n++;
          }
        }
        return { data: n, error: null };
      }
      default:
        return { data: null, error: { code: 'P0001', message: 'not_found' } };
    }
  }

  return server;
}
