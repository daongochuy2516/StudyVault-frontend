import { describe, expect, it } from 'vitest';
import {
  answer,
  buildSession,
  check,
  displayOptions,
  elapsedSec,
  finish,
  goto,
  isTimeUp,
  liveStats,
  next,
  optionLetter,
  plannedCount,
  prev,
  remainingSec,
  select,
  toggleFlag,
} from './session';
import { config, makeQuiz, q } from './testing';

const T0 = 1_700_000_000_000;

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

describe('buildSession: lọc', () => {
  const quiz = makeQuiz(10, 5);

  it('mặc định: tất cả câu theo thứ tự gốc', () => {
    const s = buildSession(quiz, config(), 1, T0);
    expect(s.questionOrder).toHaveLength(15);
    expect(s.questionOrder.slice(0, 2)).toEqual(['s1-1', 's1-2']);
    expect(s.questionOrder[10]).toBe('s2-1');
    expect(s.startedAt).toBe(T0);
    expect(s.itemId).toBe('item-1');
  });

  it('sắp theo phần rồi sort_order dù mảng vào lộn xộn', () => {
    const shuffled = { ...quiz, questions: [...quiz.questions].reverse() };
    expect(buildSession(shuffled, config(), 1).questionOrder).toEqual(
      buildSession(quiz, config(), 1).questionOrder,
    );
  });

  it('chọn phần', () => {
    const s = buildSession(quiz, config({ sectionIds: ['s2'] }), 1);
    expect(s.questionOrder).toEqual(['s2-1', 's2-2', 's2-3', 's2-4', 's2-5']);
  });

  it('khoảng câu theo number, đảo from/to nếu ngược', () => {
    const s = buildSession(quiz, config({ sectionIds: ['s1'], range: { from: 7, to: 3 } }), 1);
    expect(s.questionOrder).toEqual(['s1-3', 's1-4', 's1-5', 's1-6', 's1-7']);
  });

  it('số câu: cắt sau khi lọc; lớn hơn tập thì lấy hết; ≤ 0 = tất cả', () => {
    expect(buildSession(quiz, config({ count: 4 }), 1).questionOrder).toEqual([
      's1-1',
      's1-2',
      's1-3',
      's1-4',
    ]);
    expect(buildSession(quiz, config({ count: 100 }), 1).questionOrder).toHaveLength(15);
    expect(buildSession(quiz, config({ count: 0 }), 1).questionOrder).toHaveLength(15);
    expect(plannedCount(quiz, config({ sectionIds: ['s2'], count: 3 }))).toBe(3);
    expect(plannedCount(quiz, config({ sectionIds: ['s2'], count: 40 }))).toBe(5);
  });

  it('khoảng câu có đầu trống (NaN) thì để mở đầu đó', () => {
    const s = buildSession(quiz, config({ sectionIds: ['s1'], range: { from: NaN, to: 3 } }), 1);
    expect(s.questionOrder).toEqual(['s1-1', 's1-2', 's1-3']);
    const t = buildSession(quiz, config({ sectionIds: ['s1'], range: { from: 9, to: NaN } }), 1);
    expect(t.questionOrder).toEqual(['s1-9', 's1-10']);
  });

  it('không sửa quiz / config / phiên vào', () => {
    const frozenQuiz = deepFreeze(makeQuiz(6, 2));
    const cfg = deepFreeze(config({ shuffleQuestions: true, shuffleOptions: true, count: 5 }));
    let s = deepFreeze(buildSession(frozenQuiz, cfg, 11, T0));
    const first = frozenQuiz.questions.find((x) => x.id === s.questionOrder[0]);
    if (!first) throw new Error('thiếu câu');
    s = deepFreeze(select(s, first, 'b'));
    s = deepFreeze(next(s));
    s = deepFreeze(toggleFlag(s, s.questionOrder[1] ?? ''));
    s = deepFreeze(finish(s, T0 + 1000));
    expect(s.finishedAt).toBe(T0 + 1000);
  });

  it('count / timeLimitSec không phải số dương → null', () => {
    const s = buildSession(quiz, config({ count: NaN, timeLimitSec: NaN }), 1, T0);
    expect(s.config.count).toBeNull();
    expect(s.config.timeLimitSec).toBeNull();
    expect(s.questionOrder).toHaveLength(15);
    expect(elapsedSec(s, T0 + 5000)).toBe(5);
    expect(buildSession(quiz, config({ count: 3.7 }), 1).config.count).toBe(3);
  });

  it('onlyQuestionIds (làm lại câu sai)', () => {
    const s = buildSession(quiz, config({ onlyQuestionIds: ['s2-4', 's1-2', 'ghost'] }), 1);
    expect(s.questionOrder).toEqual(['s1-2', 's2-4']);
    expect(buildSession(quiz, config({ onlyQuestionIds: [] }), 1).questionOrder).toEqual([]);
  });

  it('thẻ (bất kỳ thẻ nào) và độ khó (câu chưa đặt độ khó bị loại); rỗng = không lọc', () => {
    const tagged = makeQuiz(0, 0, [
      q({ id: 'a', number: 1, tags: ['x'], difficulty: 1 }),
      q({ id: 'b', number: 2, tags: ['y'], difficulty: 3 }),
      q({ id: 'c', number: 3, tags: ['x', 'z'], difficulty: null }),
      q({ id: 'd', number: 4, tags: [], difficulty: 2 }),
    ]);
    const order = (c: Parameters<typeof config>[0]) =>
      buildSession(tagged, config(c), 1).questionOrder;
    expect(order({ tags: ['x'] })).toEqual(['a', 'c']);
    expect(order({ tags: ['y', 'z'] })).toEqual(['b', 'c']);
    expect(order({ difficulties: [1, 2] })).toEqual(['a', 'd']);
    expect(order({ tags: ['x'], difficulties: [1, 3] })).toEqual(['a']);
    expect(order({ tags: [], difficulties: [] })).toEqual(['a', 'b', 'c', 'd']);
    const s = buildSession(tagged, config({ tags: ['x'], difficulties: [1] }), 1);
    expect(s.config.tags).toEqual(['x']);
    expect(s.config.difficulties).toEqual([1]);
    expect('tags' in buildSession(tagged, config(), 1).config).toBe(false);
    expect(s.attemptId).toBeUndefined();
  });

  it('trộn rồi mới cắt số câu', () => {
    const s = buildSession(quiz, config({ shuffleQuestions: true, count: 5 }), 99);
    expect(s.questionOrder).toHaveLength(5);
    expect(s.questionOrder).not.toEqual(['s1-1', 's1-2', 's1-3', 's1-4', 's1-5']);
  });
});

describe('buildSession: trộn có seed', () => {
  const locked = q({ id: 'lock', section_id: 's2', number: 6, sort_order: 6, lock_options: true });
  const tf = q({
    id: 'tf',
    section_id: 's2',
    number: 7,
    sort_order: 7,
    type: 'true_false',
    options: [
      { id: 'a', md: 'Đúng' },
      { id: 'b', md: 'Sai' },
    ],
  });
  const st = q({
    id: 'st',
    section_id: 's2',
    number: 8,
    sort_order: 8,
    type: 'short_text',
    options: [],
    answer: ['x'],
  });
  const quiz = makeQuiz(30, 5, [locked, tf, st]);
  const cfg = config({ shuffleQuestions: true, shuffleOptions: true });

  it('cùng seed + config + quiz → giống hệt; khác seed → khác', () => {
    const a = buildSession(quiz, cfg, 12345, T0);
    const b = buildSession(quiz, cfg, 12345, T0);
    expect(b).toEqual(a);
    const c = buildSession(quiz, cfg, 54321, T0);
    expect(c.questionOrder).not.toEqual(a.questionOrder);
  });

  it('phương án là hoán vị; có câu bị đổi thứ tự', () => {
    const s = buildSession(quiz, cfg, 7);
    let moved = 0;
    for (const qid of s.questionOrder) {
      const order = s.optionOrder[qid] ?? [];
      const ids = quiz.questions.find((x) => x.id === qid)?.options.map((o) => o.id) ?? [];
      expect([...order].sort()).toEqual([...ids].sort());
      if (order.join() !== ids.join()) moved++;
    }
    expect(moved).toBeGreaterThan(10);
  });

  it('câu khoá, true_false, short_text không bao giờ bị trộn phương án', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = buildSession(quiz, cfg, seed);
      expect(s.optionOrder.lock).toEqual(['a', 'b', 'c', 'd']);
      expect(s.optionOrder.tf).toEqual(['a', 'b']);
      expect(s.optionOrder.st).toEqual([]);
    }
  });

  it('tắt shuffleOptions → giữ nguyên', () => {
    const s = buildSession(quiz, config({ shuffleQuestions: true }), 3);
    for (const qid of s.questionOrder) {
      const ids = quiz.questions.find((x) => x.id === qid)?.options.map((o) => o.id);
      expect(s.optionOrder[qid]).toEqual(ids);
    }
  });

  it('chữ cái hiển thị theo optionOrder', () => {
    const s = buildSession(quiz, cfg, 7);
    const question = quiz.questions.find((x) => x.id === 's1-1');
    if (!question) throw new Error('thiếu câu');
    const shown = displayOptions(s, question);
    expect(shown.map((o) => o.id)).toEqual(s.optionOrder['s1-1']);
    expect(optionLetter(0)).toBe('A');
    expect(optionLetter(3)).toBe('D');
  });
});

describe('thao tác phiên', () => {
  const multi = q({
    id: 'm',
    section_id: 's2',
    number: 9,
    sort_order: 9,
    type: 'multiple',
    answer: ['a', 'c'],
  });
  const quiz = makeQuiz(3, 0, [multi]);
  const byId = (id: string) => {
    const found = quiz.questions.find((x) => x.id === id);
    if (!found) throw new Error(id);
    return found;
  };

  it('bất biến: không sửa phiên cũ', () => {
    const s0 = buildSession(quiz, config({ mode: 'exam' }), 1, T0);
    const s1 = answer(s0, 's1-1', 'b');
    expect(s0.answers).toEqual({});
    expect(s1.answers).toEqual({ 's1-1': 'b' });
  });

  it('luyện tập single: chọn là chấm và khoá', () => {
    let s = buildSession(quiz, config(), 1, T0);
    s = select(s, byId('s1-1'), 'b');
    expect(s.answers['s1-1']).toBe('b');
    expect(s.checked['s1-1']).toBe(true);
    s = select(s, byId('s1-1'), 'a');
    expect(s.answers['s1-1']).toBe('b');
    expect(answer(s, 's1-1', 'a')).toBe(s);
  });

  it('thi thử single: đổi được, bấm lại thì bỏ chọn', () => {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, T0);
    s = select(s, byId('s1-1'), 'b');
    s = select(s, byId('s1-1'), 'c');
    expect(s.answers['s1-1']).toBe('c');
    expect(s.checked).toEqual({});
    s = select(s, byId('s1-1'), 'c');
    expect(s.answers['s1-1']).toBeUndefined();
    expect(check(s, 's1-1')).toBe(s);
  });

  it('multiple: bật / tắt, kiểm tra thì khoá; không kiểm tra khi trống', () => {
    let s = buildSession(quiz, config(), 1, T0);
    expect(check(s, 'm')).toBe(s);
    s = select(s, byId('m'), 'c');
    s = select(s, byId('m'), 'a');
    s = select(s, byId('m'), 'd');
    s = select(s, byId('m'), 'd');
    expect(s.answers.m).toEqual(['a', 'c']);
    expect(s.checked.m).toBeUndefined();
    s = check(s, 'm');
    expect(s.checked.m).toBe(true);
    expect(select(s, byId('m'), 'b')).toBe(s);
    expect(liveStats(s, quiz)).toMatchObject({ correct: 1, wrong: 0, answered: 1 });
  });

  it('luyện tập next: câu trống thành bỏ qua (lộ đáp án), câu chọn chưa kiểm tra thì chấm', () => {
    let s = buildSession(quiz, config(), 1, T0);
    s = next(s);
    expect(s.current).toBe(1);
    expect(s.skipped).toEqual(['s1-1']);
    expect(s.checked['s1-1']).toBe(true);
    expect(answer(s, 's1-1', 'a').answers['s1-1']).toBeUndefined();
    s = goto(s, 3);
    s = select(s, byId('m'), 'a');
    s = next(s); // câu cuối: đứng yên nhưng chốt
    expect(s.current).toBe(3);
    expect(s.checked.m).toBe(true);
    expect(s.skipped).toEqual(['s1-1']);
    expect(liveStats(s, quiz)).toMatchObject({ wrong: 1, skipped: 1 });
  });

  it('thi thử next / prev / goto không chốt câu', () => {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, T0);
    s = next(next(s));
    expect(s.current).toBe(2);
    expect(s.skipped).toEqual([]);
    s = prev(s);
    expect(s.current).toBe(1);
    expect(goto(s, 99).current).toBe(3);
    expect(goto(s, -5).current).toBe(0);
  });

  it('đánh dấu', () => {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, T0);
    s = toggleFlag(s, 's1-2');
    expect(s.flagged).toEqual(['s1-2']);
    s = toggleFlag(s, 's1-2');
    expect(s.flagged).toEqual([]);
    expect(toggleFlag(s, 'ghost')).toBe(s);
  });

  it('nộp rồi thì không sửa được', () => {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, T0);
    s = finish(s, T0 + 5000);
    expect(s.finishedAt).toBe(T0 + 5000);
    expect(answer(s, 's1-1', 'a')).toBe(s);
    expect(finish(s, T0 + 9000)).toBe(s);
  });

  it('đồng hồ: còn lại, hết giờ, thời gian làm không vượt giới hạn', () => {
    const s = buildSession(quiz, config({ mode: 'exam', timeLimitSec: 60 }), 1, T0);
    expect(remainingSec(s, T0 + 10_500)).toBe(50);
    expect(isTimeUp(s, T0 + 59_000)).toBe(false);
    expect(isTimeUp(s, T0 + 60_000)).toBe(true);
    const done = finish(s, T0 + 75_000, true);
    expect(elapsedSec(done)).toBe(60);
    expect(done.timedOut).toBe(true);
    const free = buildSession(quiz, config(), 1, T0);
    expect(remainingSec(free, T0 + 1)).toBeNull();
    expect(elapsedSec(free, T0 + 125_900)).toBe(125);
  });
});
