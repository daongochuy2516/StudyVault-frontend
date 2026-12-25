import { describe, expect, it } from 'vitest';
import {
  answer,
  buildSession,
  createMemoryStorage,
  restoreSession,
  SESSION_VERSION,
  type SavedSession,
  type Session,
} from '../engine';
import { config, q } from '../engine/testing';
import { DEFAULT_QUIZ_SETTINGS, toSheet, type QuizData } from '../types';
import {
  clearPendingStart,
  dealOptions,
  loadPendingStart,
  pendingSetup,
  savePendingStart,
  withExamPaper,
} from './examPaper';
import { setupSheet } from './testing';

const ATTEMPT = '11111111-1111-4111-8111-111111111111';

const quiz: QuizData = {
  item_id: 'item-1',
  language: 'vi',
  settings: { ...DEFAULT_QUIZ_SETTINGS, modes: ['exam'] },
  question_count: 3,
  updated_at: '2026-01-01T00:00:00Z',
  sections: [{ id: 's1', key: 'c1', title: 'Phần I', description: 'Đọc đoạn văn', sort_order: 0 }],
  questions: ['q1', 'q2', 'q3'].map((id, i) =>
    q({
      id,
      section_id: 's1',
      number: i + 1,
      sort_order: i,
      stem_md: `Đề của ${id}`,
      options: ['a', 'b', 'c', 'd', 'e', 'f'].map((o) => ({ id: o, md: `${id}-${o}` })),
      answer: 'a',
      lock_options: id === 'q3',
    }),
  ),
};
const sheet = setupSheet(quiz);
const paper = (ids: string[]) => {
  const s = toSheet(quiz);
  return {
    ...s,
    answers_included: false,
    questions: s.questions.filter((x) => ids.includes(x.id)),
    assets: [],
    paper: null,
  };
};

function examSession(over: Partial<Session> = {}): Session {
  const s = buildSession(sheet, config({ mode: 'exam', shuffleOptions: true }), 7, 1_000);
  return { ...s, attemptId: ATTEMPT, exam: { status: 'open' }, ...over };
}

describe('withExamPaper', () => {
  it('quiz chưa giao đề không mang chữ nào của đề', () => {
    expect(JSON.stringify(sheet)).not.toMatch(/Đề của|q1-a|Đọc đoạn văn/);
  });

  it('điền đúng câu trong phiên, câu khác vẫn trống', () => {
    const merged = withExamPaper(sheet, paper(['q2']));
    expect(merged.questions.map((x) => x.stem_md)).toEqual(['', 'Đề của q2', '']);
    expect(merged.sections[0]!.description).toBe('Đọc đoạn văn');
    expect(withExamPaper(sheet, null)).toBe(sheet);
    expect(withExamPaper(quiz, paper(['q2']))).toBe(quiz);
  });
});

describe('dealOptions', () => {
  it('trộn phương án sau khi có đề: cùng seed cùng thứ tự, tôn trọng khoá phương án', () => {
    const merged = withExamPaper(sheet, paper(['q1', 'q2', 'q3']));
    const s = examSession();
    const dealt = dealOptions(s, merged);
    expect(dealt.optionOrder).toEqual(dealOptions(s, merged).optionOrder);
    expect([...dealt.optionOrder.q1!].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(dealt.optionOrder.q1).not.toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(dealt.optionOrder.q3).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    const plain = dealOptions({ ...s, config: { ...s.config, shuffleOptions: false } }, merged);
    expect(plain.optionOrder.q1).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });
});

describe('restoreSession khi chưa có đề', () => {
  it('giữ nguyên câu trả lời và thứ tự phương án, rồi đối chiếu khi đề tới', () => {
    const merged = withExamPaper(sheet, paper(['q1', 'q2', 'q3']));
    let s = dealOptions(examSession(), merged);
    s = answer(s, 'q1', 'c');
    const saved: SavedSession = { version: SESSION_VERSION, savedAt: 2_000, session: s };
    const kept = restoreSession(saved, sheet, 3_000)!;
    expect(kept.answers).toEqual({ q1: 'c' });
    expect(kept.optionOrder).toEqual(s.optionOrder);
    const back = restoreSession({ ...saved, session: kept }, merged, 3_000)!;
    expect(back.answers).toEqual({ q1: 'c' });
    expect(back.optionOrder).toEqual(s.optionOrder);
  });
});

describe('lần bấm Bắt đầu chưa có phản hồi', () => {
  it('cùng lựa chọn, cùng người thì dùng lại phiên; khác thì không', () => {
    const storage = createMemoryStorage();
    const session = examSession({ startedAt: Date.now() });
    const setup = { timeMin: 45 };
    savePendingStart(storage, 'u1', { key: 'k', session, quizAt: quiz.updated_at, setup });
    expect(loadPendingStart(storage, 'item-1', 'u1', 'k')?.attemptId).toBe(ATTEMPT);
    expect(loadPendingStart(storage, 'item-1', 'u1', 'khác')).toBeNull();
    expect(loadPendingStart(storage, 'item-1', 'u2', 'k')).toBeNull();
    expect(pendingSetup(storage, quiz, 'u1')).toEqual(setup);
    expect(pendingSetup(storage, quiz, 'u2')).toBeUndefined();
    expect(pendingSetup(storage, { ...quiz, updated_at: 'mới' }, 'u1')).toBeUndefined();
    // Người khác trên cùng máy không xoá được.
    clearPendingStart(storage, 'item-1', 'u2');
    expect(loadPendingStart(storage, 'item-1', 'u1', 'k')).not.toBeNull();
    clearPendingStart(storage, 'item-1', 'u1');
    expect(loadPendingStart(storage, 'item-1', 'u1', 'k')).toBeNull();
  });

  it('quá 12 giờ thì bỏ (server có thể đã xoá phiên hoặc không nhận bài nữa)', () => {
    const storage = createMemoryStorage();
    const session = examSession({ startedAt: Date.now() - 13 * 3600_000 });
    savePendingStart(storage, 'u1', { key: 'k', session, quizAt: quiz.updated_at, setup: {} });
    expect(loadPendingStart(storage, 'item-1', 'u1', 'k')).toBeNull();
    expect(pendingSetup(storage, quiz, 'u1')).toBeUndefined();
  });
});
