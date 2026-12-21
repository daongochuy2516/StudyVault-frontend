import { describe, expect, it } from 'vitest';
import {
  buildSession,
  createMemoryStorage,
  finish,
  loadSession,
  saveSession,
  type Session,
} from '../engine';
import { markOfflineCopy } from '../../../lib/offline/copies';
import { config, q } from '../engine/testing';
import { DEFAULT_QUIZ_SETTINGS, type PlayerQuiz, type QuizData } from '../types';
import {
  loadPaperSession,
  paperConfig,
  parsePane,
  questionLabel,
  questionPage,
  resolvePaperView,
  retryConfig,
  sheetGroups,
  withRevealedKey,
} from './paperSession';

const quiz: QuizData = {
  item_id: 'paper-1',
  language: 'vi',
  settings: DEFAULT_QUIZ_SETTINGS,
  question_count: 4,
  updated_at: '2026-01-01T00:00:00Z',
  sections: [
    { id: 's2', key: 'p2', title: 'Phần II', description: null, sort_order: 1 },
    { id: 's1', key: 'p1', title: 'Phần I', description: null, sort_order: 0 },
  ],
  questions: [
    q({ id: 'b1', section_id: 's2', number: 1, stem_md: 'Câu 1a', source_ref: 'tr. 3' }),
    q({ id: 'a2', section_id: 's1', number: 2, stem_md: 'Câu 2', sort_order: 2 }),
    q({ id: 'a1', section_id: 's1', number: 1, stem_md: 'Câu 1', source_ref: 'tr. 1' }),
    q({ id: 'b2', section_id: 's2', number: 2, stem_md: 'Đề thật', sort_order: 2 }),
  ],
};

describe('paperConfig', () => {
  it('mọi câu, đúng thứ tự đề, không trộn; giờ chỉ khi thi', () => {
    expect(paperConfig('exam', 45)).toEqual({
      mode: 'exam',
      sectionIds: [],
      range: null,
      count: null,
      shuffleQuestions: false,
      shuffleOptions: false,
      timeLimitSec: 2700,
    });
    expect(paperConfig('practice', 45).timeLimitSec).toBeNull();
    expect(paperConfig('exam', null).timeLimitSec).toBeNull();
    const s = buildSession(quiz, paperConfig('exam', null), 7);
    expect(s.questionOrder).toEqual(['a1', 'a2', 'b1', 'b2']);
    expect(s.optionOrder.a1).toEqual(['a', 'b', 'c', 'd']);
  });

  it('làm lại câu sai: chỉ các câu đó, vẫn không trộn; thi thử giữ giờ, luyện tập không giờ', () => {
    const c = retryConfig(paperConfig('exam', 30), ['b2', 'a1']);
    expect(c).toMatchObject({
      mode: 'exam',
      shuffleQuestions: false,
      shuffleOptions: false,
      timeLimitSec: 1800,
      onlyQuestionIds: ['b2', 'a1'],
    });
    expect(buildSession(quiz, c, 1).questionOrder).toEqual(['a1', 'b2']);
    expect(retryConfig(paperConfig('exam', null), ['a1']).timeLimitSec).toBeNull();
    expect(retryConfig(paperConfig('practice', 30), ['a1']).timeLimitSec).toBeNull();
  });
});

describe('nhãn, trang, nhóm', () => {
  it('nhãn từ đề giả, không thì số câu; trang từ source_ref', () => {
    expect(questionLabel(quiz.questions[0]!)).toBe('1a');
    expect(questionLabel(quiz.questions[3]!)).toBe('2');
    expect(questionPage(quiz.questions[0]!)).toBe(3);
    expect(questionPage(quiz.questions[1]!)).toBeNull();
  });

  it('phiếu theo thứ tự đề, chỉ câu của phiên; tiêu đề phần khi có nhiều phần', () => {
    const groups = sheetGroups(quiz, ['b2', 'a1', 'b1'], 'Không tên');
    expect(groups.map((g) => [g.title, g.questions.map((x) => x.id)])).toEqual([
      ['Phần I', ['a1']],
      ['Phần II', ['b1', 'b2']],
    ]);
    const one = sheetGroups(quiz, ['b1', 'b2'], 'Không tên');
    expect(one).toHaveLength(1);
    expect(one[0]!.title).toBeNull();
  });

  it('điền đáp án đã mở vào phiếu thi', () => {
    const sheet: PlayerQuiz = {
      ...quiz,
      questions: quiz.questions.map((x) => ({ ...x, answer: null, explanation_md: null })),
    };
    const map = withRevealedKey(sheet, { a1: { q: 'a1', answer: 'c', explanation_md: 'Vì vậy' } });
    expect(map.get('a1')).toMatchObject({
      answer: 'c',
      explanation_md: 'Vì vậy',
      has_explanation: true,
    });
    expect(map.get('a2')?.answer).toBeNull();
  });

  it('ô hiển thị trên URL, giá trị lạ dùng mặc định', () => {
    expect(parsePane('sheet', 'paper')).toBe('sheet');
    expect(parsePane('x', 'paper')).toBe('paper');
    expect(parsePane(null, 'sheet')).toBe('sheet');
  });
});

describe('resolvePaperView', () => {
  const open = buildSession(quiz, paperConfig('exam', null), 1);
  const pending: Session = { ...finish(open), exam: { status: 'pending' } };
  const graded: Session = { ...finish(open), exam: { status: 'graded' } };

  it('không có kho đáp án; màn không hiện được thì về màn hợp lý', () => {
    expect(resolvePaperView('bank', null)).toBe('setup');
    expect(resolvePaperView('play', null)).toBe('setup');
    expect(resolvePaperView('result', open)).toBe('play');
    expect(resolvePaperView(null, open)).toBe('setup');
  });

  it('bài đã nộp chưa có điểm: mở lại trang tới màn chấm, chưa xem lại được', () => {
    expect(resolvePaperView(null, pending)).toBe('result');
    expect(resolvePaperView('review', pending)).toBe('result');
    expect(resolvePaperView('review', graded)).toBe('review');
  });
});

describe('loadPaperSession', () => {
  it('bài thi cũ chấm trên máy đang dở: chuyển sang chấm trên máy chủ (khách có bí mật)', () => {
    const storage = createMemoryStorage();
    const s = buildSession(quiz, config({ mode: 'exam' }), 1);
    saveSession(storage, s);
    const loaded = loadPaperSession(quiz, storage, 'guest', { keyed: true, guest: true });
    expect(loaded?.exam?.status).toBe('open');
    expect(loaded?.exam?.secret).toMatch(/^[0-9a-f]{64}$/);
    expect(loaded?.attemptId).toBeTruthy();
    expect(loadSession(storage, quiz.item_id)?.session.attemptId).toBe(loaded?.attemptId);
  });

  it('bỏ phiên luyện tập khi đề không còn đáp án, và bài thi cũ đã nộp', () => {
    const storage = createMemoryStorage();
    saveSession(storage, buildSession(quiz, config({ mode: 'practice' }), 1));
    expect(loadPaperSession(quiz, storage, 'guest', { keyed: false, guest: true })).toBeNull();
    expect(loadSession(storage, quiz.item_id)).toBeNull();

    saveSession(storage, finish(buildSession(quiz, config({ mode: 'exam' }), 1)));
    expect(loadPaperSession(quiz, storage, 'guest', { keyed: true, guest: true })).toBeNull();
  });

  it('bản lưu offline không đáp án: không mở phiên luyện tập dở nhưng không xoá nó', () => {
    const storage = createMemoryStorage();
    const s = buildSession(quiz, config({ mode: 'practice' }), 1);
    saveSession(storage, s);
    const offline: PlayerQuiz = { ...quiz };
    markOfflineCopy(offline, Date.now());
    expect(loadPaperSession(offline, storage, 'guest', { keyed: false, guest: true })).toBeNull();
    expect(loadSession(storage, quiz.item_id)?.session.config.mode).toBe('practice');
    // Có mạng lại, bản có đáp án: tiếp tục được.
    expect(
      loadPaperSession(quiz, storage, 'guest', { keyed: true, guest: true })?.config.mode,
    ).toBe('practice');
  });
});
