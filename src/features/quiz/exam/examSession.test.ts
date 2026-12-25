import { describe, expect, it } from 'vitest';
import type { ExamResult } from '../../../api/exams';
import { initialContentMode, MODE_HINT_KEY, readModeHint, writeModeHint } from '../contentMode';
import {
  answer,
  buildSession,
  createMemoryStorage,
  finish,
  remainingSec,
  summaryFromGrade,
  withoutDetail,
  summarize,
  type Session,
} from '../engine';
import { config, q } from '../engine/testing';
import { DEFAULT_QUIZ_SETTINGS, type QuizData } from '../types';
import {
  applyExamStart,
  applyServerClock,
  examAnswers,
  examStartInput,
  examSubmitInput,
  isStrictOpen,
  sameGrade,
  withGrade,
} from './examSession';

const SECRET = 'f'.repeat(64);

const quiz: QuizData = {
  item_id: 'quiz-1',
  language: 'vi',
  settings: DEFAULT_QUIZ_SETTINGS,
  question_count: 3,
  updated_at: '2026-01-01T00:00:00Z',
  sections: [
    { id: 's1', key: 'c1', title: 'Chương 1', description: null, sort_order: 0 },
    { id: 's2', key: 'c2', title: 'Chương 2', description: null, sort_order: 1 },
  ],
  questions: [
    q({ id: 'q1', number: 1, answer: 'a', explanation_md: 'Giải thích 1' }),
    q({ id: 'q2', number: 2, sort_order: 1, answer: 'b' }),
    q({ id: 'q3', section_id: 's2', number: 1, answer: 'a' }),
  ],
};

function examSession() {
  return {
    ...buildSession(quiz, config({ mode: 'exam', timeLimitSec: 30 }), 1, 1_000_000),
    attemptId: '44444444-4444-4444-8444-444444444444',
  };
}

function result(reveal: boolean): ExamResult {
  return {
    session_id: 'sess-1',
    quiz_id: 'quiz-1',
    attempt_id: null,
    final: true,
    replayed: false,
    submitted_at: '2026-01-01T00:10:00Z',
    late: true,
    time_unverified: false,
    duration_s: 42,
    correct: 1,
    wrong: 1,
    blank: 1,
    total: 3,
    score_pct: 33.3,
    reveal,
    results: reveal
      ? [
          { q: 'q1', c: 'a', ok: true, answer: 'a', explanation_md: 'Giải thích 1' },
          { q: 'q2', c: 'a', ok: false, answer: 'b', explanation_md: null },
          { q: 'q3', c: null, ok: null, answer: 'a', explanation_md: null },
        ]
      : [
          { q: 'q1', c: 'a' },
          { q: 'q2', c: 'a' },
          { q: 'q3', c: null },
        ],
    per_section: [
      { section_id: 's2', correct: 0, wrong: 0, blank: 1, total: 1 },
      { section_id: 's1', correct: 1, wrong: 1, blank: 0, total: 2 },
    ],
    assets: [],
  };
}

describe('examSession', () => {
  it('start: tài khoản gửi client_id, khách gửi bí mật; giới hạn thời gian kẹp 60..36000', () => {
    const s = examSession();
    const account = examStartInput(s);
    expect(account).toMatchObject({ quiz_id: 'quiz-1', client_id: s.attemptId, time_limit_s: 60 });
    expect(account.secret).toBeUndefined();
    const guest = examStartInput({ ...s, exam: { status: 'open', secret: SECRET } });
    expect(guest.secret).toBe(SECRET);
    expect(guest.client_id).toBeUndefined();
  });

  it('nộp: mọi câu theo thứ tự làm, bỏ trống = null; chưa có session_id thì gửi kèm phần start', () => {
    let s: Session = examSession();
    s = answer(s, 'q2', 'a');
    expect(examAnswers(s)).toEqual(
      s.questionOrder.map((id) => ({ q: id, c: id === 'q2' ? 'a' : null })),
    );
    const lazy = examSubmitInput({ ...s, exam: { status: 'pending', secret: SECRET } });
    expect(lazy.session_id).toBeUndefined();
    expect(lazy.start).toMatchObject({ secret: SECRET, started_at: expect.any(String) });
    const resumed = examSubmitInput({
      ...s,
      exam: { status: 'pending', sessionId: 'sess-1', sent: 2 },
    });
    expect(resumed).toMatchObject({
      session_id: 'sess-1',
      resume: { session_id: 'sess-1', sent: 2 },
    });
    expect(resumed.start).toBeUndefined();
  });

  it('applyExamStart: ghi session_id, bỏ câu server không nhận', () => {
    const s = applyExamStart(examSession(), {
      session_id: 'sess-9',
      started_at: '2026-01-01T00:00:00Z',
      deadline_at: null,
      server_now: '2026-01-01T00:00:00Z',
      question_ids: ['q1', 'q3'],
    });
    expect(s.questionOrder.sort()).toEqual(['q1', 'q3']);
    expect(s.exam?.sessionId).toBe('sess-9');
  });

  it('withGrade: lưu điểm, không lưu đáp án / lời giải', () => {
    const s = withGrade(
      { ...finish(examSession(), 1_010_000), exam: { status: 'pending', sent: 2 } },
      result(true),
    );
    expect(s.exam).toMatchObject({ status: 'graded', sessionId: 'sess-1' });
    expect(s.exam?.sent).toBeUndefined();
    expect(JSON.stringify(s)).not.toContain('Giải thích 1');
    expect(s.exam?.grade?.ok).toEqual({ q1: true, q2: false, q3: null });
    expect(sameGrade(s.exam?.grade, s.exam!.grade!)).toBe(true);
    expect(sameGrade(undefined, s.exam!.grade!)).toBe(false);
  });

  it('summaryFromGrade: công tắc tắt thì không có chi tiết; bật thì đúng / sai từng câu, phần theo thứ tự', () => {
    const base = finish(examSession(), 1_010_000);
    const off = summaryFromGrade(withGrade(base, result(false)).exam!.grade!, base, quiz);
    expect(off).toMatchObject({ detail: false, correct: 1, wrong: 1, blank: 1, late: true });
    expect(off.wrongIds).toEqual([]);
    expect(off.perSection).toEqual([]);

    const on = summaryFromGrade(withGrade(base, result(true)).exam!.grade!, base, quiz);
    expect(on.detail).toBe(true);
    expect(on.correctIds).toEqual(['q1']);
    expect(on.wrongIds).toEqual(['q2']);
    expect(on.blankIds).toEqual(['q3']);
    expect(on.perSection.map((p) => p.sectionId)).toEqual(['s1', 's2']);
    expect(on.durationSec).toBe(42);
  });

  it('withoutDetail bỏ đúng / sai từng câu của tổng kết trên máy', () => {
    const local = summarize(finish(answer(examSession(), 'q1', 'a'), 1_010_000), quiz);
    expect(local.detail).toBe(true);
    const bare = withoutDetail(local);
    expect(bare).toMatchObject({ detail: false, correct: local.correct, wrongIds: [] });
  });
});

describe('contentMode', () => {
  it('lần đầu xin setup; người soạn luôn practice; có gợi ý thì theo gợi ý', () => {
    const s = createMemoryStorage();
    expect(initialContentMode(s, 'a', false)).toBe('setup');
    expect(initialContentMode(s, 'a', true)).toBe('practice');
    writeModeHint(s, 'a', 'practice');
    expect(initialContentMode(s, 'a', false)).toBe('practice');
    expect(readModeHint(s, 'b')).toBeNull();
  });

  it('danh sách mục cho biết chế độ thì theo đó, hơn cả gợi ý cũ', () => {
    const s = createMemoryStorage();
    expect(initialContentMode(s, 'a', false, ['practice', 'exam'])).toBe('practice');
    expect(initialContentMode(s, 'a', false, ['exam'])).toBe('setup');
    expect(initialContentMode(s, 'a', true, ['exam'])).toBe('practice');
    writeModeHint(s, 'a', 'practice');
    expect(initialContentMode(s, 'a', false, ['exam'])).toBe('setup');
    expect(initialContentMode(s, 'a', false, null)).toBe('practice');
  });

  it('dữ liệu hỏng thì bỏ qua; giữ tối đa 200 quiz mới ghi nhất', () => {
    const s = createMemoryStorage({ [MODE_HINT_KEY]: '{nope' });
    expect(readModeHint(s, 'a')).toBeNull();
    s.setItem(MODE_HINT_KEY, JSON.stringify({ a: 'edit', b: 'setup', c: 'questions' }));
    expect(readModeHint(s, 'a')).toBeNull();
    expect(readModeHint(s, 'b')).toBe('setup');
    // Gợi ý của bản cũ (trước D-74).
    expect(readModeHint(s, 'c')).toBeNull();
    for (let i = 0; i < 205; i++) writeModeHint(s, `q${i}`, 'practice');
    expect(readModeHint(s, 'b')).toBeNull();
    expect(readModeHint(s, 'q4')).toBeNull();
    expect(readModeHint(s, 'q5')).toBe('practice');
    expect(readModeHint(s, 'q204')).toBe('practice');
  });
});

describe('giờ theo server (D-68)', () => {
  const at = (ms: number) => new Date(ms).toISOString();
  const SERVER = Date.parse('2026-01-01T00:00:00Z');

  it('đồng hồ máy lệch hẳn server: thời gian còn lại vẫn theo server', () => {
    const s = examSession();
    const now = 5_000_000_000;
    const next = applyServerClock(
      s,
      { deadline_at: at(SERVER + 90_000), server_now: at(SERVER), time_limit_s: 600 },
      now,
    );
    expect(next.config.timeLimitSec).toBe(600);
    expect(remainingSec(next, now)).toBe(90);
    // Hỏi lại sau 30 giây, lệch dưới ngưỡng: giữ nguyên phiên (không ghi lại localStorage).
    const again = applyServerClock(
      next,
      { deadline_at: at(SERVER + 90_000), server_now: at(SERVER + 30_400), time_limit_s: 600 },
      now + 30_000,
    );
    expect(again).toBe(next);
  });

  it('không giới hạn giờ: không đổi phiên', () => {
    const s = examSession();
    const state = { deadline_at: null, server_now: at(SERVER), time_limit_s: null };
    expect(applyServerClock(s, state)).toBe(s);
  });

  it('start_exam của quiz cố định: lấy giới hạn của server, đánh dấu strict', () => {
    const s = applyExamStart(
      { ...examSession(), exam: { status: 'open' } },
      {
        session_id: 'sess-1',
        started_at: at(SERVER),
        deadline_at: at(SERVER + 2_700_000),
        server_now: at(SERVER),
        question_ids: ['q1', 'q2', 'q3'],
        time_limit_s: 2700,
        strict: true,
      },
      1_000_000,
    );
    expect(s.config.timeLimitSec).toBe(2700);
    expect(s.startedAt).toBe(1_000_000);
    expect(isStrictOpen(s)).toBe(true);
    expect(isStrictOpen(finish(s))).toBe(false);
  });

  it('server nộp thay: lựa chọn của phiên theo câu server đã chấm', () => {
    let s: Session = { ...examSession(), exam: { status: 'pending', sessionId: 'sess-1' } };
    s = answer(answer(s, 'q1', 'b'), 'q3', 'a');
    const auto = withGrade(s, { ...result(false), auto_submitted: true });
    expect(auto.answers).toEqual({ q1: 'a', q2: 'a' });
    expect(auto.exam?.grade?.autoSubmitted).toBe(true);
    expect(summaryFromGrade(auto.exam!.grade!, auto, quiz).autoSubmitted).toBe(true);
    expect(withGrade(s, result(false)).answers).toEqual(s.answers);
  });
});
