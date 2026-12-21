import { describe, expect, it } from 'vitest';
import { answer, buildSession, finish, next, select } from './session';
import { newlyGraded, scorePercent, summarize } from './summary';
import { config, makeQuiz } from './testing';

const T0 = 1_700_000_000_000;

describe('summarize', () => {
  const quiz = makeQuiz(3, 2); // đáp án mọi câu là 'a'

  it('đếm đúng / sai / bỏ trống, điểm, thời gian, theo phần', () => {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, T0);
    s = answer(s, 's1-1', 'a');
    s = answer(s, 's1-2', 'b');
    s = answer(s, 's2-1', 'a');
    s = answer(s, 's2-2', 'a');
    s = finish(s, T0 + 90_400);
    const r = summarize(s, quiz);
    expect(r).toMatchObject({
      total: 5,
      correct: 3,
      wrong: 1,
      blank: 1,
      scorePct: 60,
      durationSec: 90,
      timedOut: false,
      correctIds: ['s1-1', 's2-1', 's2-2'],
      wrongIds: ['s1-2'],
      blankIds: ['s1-3'],
    });
    expect(r.results['s1-2']).toBe('wrong');
    expect(r.perSection).toEqual([
      { sectionId: 's1', title: 'Phần 1', total: 3, correct: 1, wrong: 1, blank: 1 },
      { sectionId: 's2', title: 'Phần 2', total: 2, correct: 2, wrong: 0, blank: 0 },
    ]);
  });

  it('chưa nộp thì tính thời gian tới now; bỏ câu đã bị xoá khỏi quiz', () => {
    let s = buildSession(quiz, config({ sectionIds: ['s1'] }), 1, T0);
    s = answer(s, 's1-1', 'a');
    const edited = { ...quiz, questions: quiz.questions.filter((x) => x.id !== 's1-3') };
    const r = summarize(s, edited, T0 + 30_000);
    expect(r.total).toBe(2);
    expect(r.durationSec).toBe(30);
    expect(r.perSection).toHaveLength(1);
  });

  it('phần trăm: 100 chỉ khi đúng hết, 0 chỉ khi không đúng câu nào', () => {
    expect(scorePercent(199, 200)).toBe(99);
    expect(scorePercent(1, 200)).toBe(1);
    expect(scorePercent(200, 200)).toBe(100);
    expect(scorePercent(0, 5)).toBe(0);
    expect(scorePercent(2, 3)).toBe(67);
  });

  it('phiên rỗng: điểm 0', () => {
    const s = buildSession(quiz, config({ onlyQuestionIds: [] }), 1, T0);
    expect(summarize(s, quiz, T0)).toMatchObject({ total: 0, scorePct: 0, perSection: [] });
  });
});

describe('newlyGraded', () => {
  const quiz = makeQuiz(3, 0); // đáp án mọi câu là 'a'
  const byId = new Map(quiz.questions.map((x) => [x.id, x]));
  const [q1, q2] = quiz.questions;

  it('luyện tập: chỉ câu vừa chấm, chia đúng / sai; bỏ qua không tính', () => {
    const s0 = buildSession(quiz, config(), 1, T0);
    const s1 = select(s0, q1!, 'b'); // chấm ngay: sai
    expect(newlyGraded(s0, s1, byId)).toEqual({ correctIds: [], wrongIds: ['s1-1'] });
    // Chấm rồi thì lần sau không tính lại
    const s2 = next(s1);
    expect(newlyGraded(s1, s2, byId)).toEqual({ correctIds: [], wrongIds: [] });
    const s3 = select(s2, q2!, 'a');
    expect(newlyGraded(s2, s3, byId)).toEqual({ correctIds: ['s1-2'], wrongIds: [] });
    // Bỏ qua câu trống: lộ đáp án nhưng là bỏ trống
    const at3 = next(s3);
    const s4 = next(at3);
    expect(s4.checked['s1-3']).toBe(true);
    expect(newlyGraded(at3, s4, byId)).toEqual({ correctIds: [], wrongIds: [] });
  });

  it('thi thử: không chấm giữa chừng', () => {
    const s0 = buildSession(quiz, config({ mode: 'exam' }), 1, T0);
    const s1 = { ...answer(s0, 's1-1', 'b'), checked: { 's1-1': true } };
    expect(newlyGraded(s0, s1, byId)).toEqual({ correctIds: [], wrongIds: [] });
  });
});
