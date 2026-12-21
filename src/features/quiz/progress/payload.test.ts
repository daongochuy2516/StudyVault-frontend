import { describe, expect, it } from 'vitest';
import { answer, buildSession, finish, select, toggleFlag, type Session } from '../engine';
import { config, makeQuiz, q } from '../engine/testing';
import { attemptConfig, buildAttemptPayload, MAX_DURATION_S, MAX_TEXT_CHOICE } from './payload';

const T0 = 1_700_000_000_000;
const ID = '0b9f7f3a-2c1d-4e5f-8a9b-0c1d2e3f4a5b';

describe('attemptConfig', () => {
  it('bỏ onlyQuestionIds, giữ số câu; khoảng mở thành null', () => {
    const ids = Array.from(
      { length: 2000 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    const cfg = buildSession(
      makeQuiz(5, 0),
      config({ onlyQuestionIds: ids, range: { from: Number.NaN, to: 3 }, tags: ['x'] }),
      1,
    ).config;
    const out = attemptConfig(cfg);
    expect(out).not.toHaveProperty('onlyQuestionIds');
    expect(out.onlyCount).toBe(2000);
    expect(out.range).toEqual({ from: null, to: 3 });
    expect(out.tags).toEqual(['x']);
    expect(out.mode).toBe('practice');
    expect(new TextEncoder().encode(JSON.stringify(out)).length).toBeLessThan(4096);
  });

  it('không có onlyQuestionIds thì không có onlyCount; không có khoảng thì null', () => {
    const out = attemptConfig(config({ mode: 'exam', timeLimitSec: 600 }));
    expect(out).not.toHaveProperty('onlyCount');
    expect(out.range).toBeNull();
    expect(out.timeLimitSec).toBe(600);
  });
});

describe('buildAttemptPayload', () => {
  const quiz = makeQuiz(4, 0, [
    q({
      id: 'txt',
      section_id: 's1',
      number: 9,
      sort_order: 9,
      type: 'short_text',
      options: [],
      answer: ['Hà Nội'],
    }),
    q({
      id: 'multi',
      section_id: 's1',
      number: 10,
      sort_order: 10,
      type: 'multiple',
      answer: ['a', 'c'],
    }),
  ]);

  function session(mode: 'practice' | 'exam' = 'exam'): Session {
    return { ...buildSession(quiz, config({ mode }), 1, T0), attemptId: ID };
  }

  it('nộp bài: mọi câu theo thứ tự làm, trống = null, đánh dấu = f', () => {
    let s = session();
    s = answer(s, 's1-1', 'b');
    s = select(
      s,
      quiz.questions.find((x) => x.id === 'multi')!,
      'c',
    );
    s = answer(s, 'txt', 'ha noi');
    s = toggleFlag(s, 's1-2');
    s = finish(s, T0 + 65_000);
    const p = buildAttemptPayload(s, { final: true }, T0 + 99_000);
    expect(p).toMatchObject({
      quiz_id: 'item-1',
      client_id: ID,
      mode: 'exam',
      final: true,
      duration_s: 65,
      started_at: new Date(T0).toISOString(),
    });
    expect(p.answers).toEqual([
      { q: 's1-1', c: 'b' },
      { q: 's1-2', c: null, f: true },
      { q: 's1-3', c: null },
      { q: 's1-4', c: null },
      { q: 'txt', c: 'ha noi' },
      { q: 'multi', c: ['c'] },
    ]);
    // Không gửi điểm: server tự chấm
    expect(p).not.toHaveProperty('correct');
  });

  it('ghi dần: chỉ câu được nêu, bỏ trùng và câu ngoài phiên', () => {
    let s = session('practice');
    s = answer(s, 's1-3', 'a');
    const p = buildAttemptPayload(
      s,
      { final: false, questionIds: ['s1-3', 's1-3', 'ghost'] },
      T0 + 5000,
    );
    expect(p.final).toBe(false);
    expect(p.answers).toEqual([{ q: 's1-3', c: 'a' }]);
    expect(p.duration_s).toBe(5);
  });

  it('cắt câu trả lời gõ quá dài theo giới hạn của server', () => {
    const s = answer(session(), 'txt', 'x'.repeat(MAX_TEXT_CHOICE + 50));
    const p = buildAttemptPayload(s, { final: true }, T0);
    expect(p.answers.find((a) => a.q === 'txt')?.c).toHaveLength(MAX_TEXT_CHOICE);
  });

  it('không sửa phiên vào (mảng lựa chọn là bản sao)', () => {
    const s = select(
      session(),
      quiz.questions.find((x) => x.id === 'multi')!,
      'a',
    );
    const p = buildAttemptPayload(s, { final: true }, T0);
    const c = p.answers.find((a) => a.q === 'multi')?.c;
    expect(c).toEqual(['a']);
    expect(c).not.toBe(s.answers.multi);
  });

  it('tab luyện tập để mở hơn 7 ngày: duration_s kẹp về giới hạn của server', () => {
    const s = answer(session('practice'), 's1-1', 'a');
    const p = buildAttemptPayload(s, { final: false, questionIds: ['s1-1'] }, T0 + 9 * 86_400_000);
    expect(p.duration_s).toBe(MAX_DURATION_S);
  });

  it('thiếu attemptId thì ném lỗi', () => {
    const s = buildSession(quiz, config(), 1, T0);
    expect(() => buildAttemptPayload(s, { final: true })).toThrow('attemptId');
  });
});
