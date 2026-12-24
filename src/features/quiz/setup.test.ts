import { describe, expect, it } from 'vitest';
import { plannedCount } from './engine';
import { makeQuiz, q } from './engine/testing';
import {
  countChoices,
  draftToConfig,
  fixedTimeMin,
  initialDraft,
  onlyIdsConfig,
  quizHasDifficulty,
  quizTags,
  rangeSectionId,
  timeChoices,
  toggleSection,
  toggleValue,
  withFixedTime,
  type SetupDraft,
} from './setup';
import { formatDuration, isPlainText, localDateStamp, parsePositiveInt } from './util';

const draft = (patch: Partial<SetupDraft> = {}): SetupDraft => ({
  sectionIds: [],
  mode: 'practice',
  count: null,
  rangeFrom: '',
  rangeTo: '',
  timeMin: 30,
  shuffleQuestions: true,
  shuffleOptions: true,
  tags: [],
  difficulties: [],
  ...patch,
});

describe('setup', () => {
  it('toggleSection: từ "tất cả" chọn một phần; bỏ hết / chọn đủ thì về tất cả', () => {
    const all = ['s1', 's2', 's3'];
    expect(toggleSection([], 's2', all)).toEqual(['s2']);
    expect(toggleSection(['s2'], 's2', all)).toEqual([]);
    expect(toggleSection(['s1', 's2'], 's3', all)).toEqual([]);
    expect(toggleSection(['s1'], 's3', all)).toEqual(['s1', 's3']);
  });

  it('draftToConfig: khoảng một đầu trống, thời gian chỉ ở thi thử', () => {
    const quiz = makeQuiz(10, 0); // một phần
    expect(draftToConfig(draft(), quiz).range).toBeNull();
    expect(draftToConfig(draft(), quiz).timeLimitSec).toBeNull();
    const c = draftToConfig(draft({ mode: 'exam', rangeFrom: '5', rangeTo: '' }), quiz);
    expect(c.range?.from).toBe(5);
    expect(Number.isNaN(c.range?.to)).toBe(true);
    expect(c.timeLimitSec).toBe(1800);
  });

  it('rangeSectionId: chỉ khi đúng một phần có hiệu lực', () => {
    const two = makeQuiz(10, 5);
    expect(rangeSectionId(two, [])).toBeNull();
    expect(rangeSectionId(two, ['s1', 's2'])).toBeNull();
    expect(rangeSectionId(two, ['s2'])).toBe('s2');
    expect(rangeSectionId(two, ['gone'])).toBeNull();
    // Quiz có hai phần nhưng chỉ một phần có câu: coi như một phần
    expect(rangeSectionId(makeQuiz(10, 0), [])).toBe('s1');
  });

  it('L5: số câu đánh lại mỗi phần; nhiều phần thì bỏ khoảng, một phần thì lọc đúng phần đó', () => {
    const quiz = makeQuiz(10, 5);
    const ranged = { rangeFrom: '1', rangeTo: '2' };
    // Tất cả + 1–2: không được thành 4 câu (câu 1–2 của mỗi phần)
    const all = draftToConfig(draft(ranged), quiz);
    expect(all.range).toBeNull();
    expect(plannedCount(quiz, all)).toBe(15);
    expect(draftToConfig(draft({ ...ranged, sectionIds: ['s1', 's2'] }), quiz).range).toBeNull();
    const one = draftToConfig(draft({ ...ranged, sectionIds: ['s2'] }), quiz);
    expect(one.range).toEqual({ from: 1, to: 2 });
    expect(plannedCount(quiz, one)).toBe(2);
  });

  it('initialDraft theo cài đặt quiz khi chưa có tuỳ chọn; chế độ không được phép bị thay', () => {
    const quiz = makeQuiz();
    quiz.settings = { ...quiz.settings, modes: ['exam'], defaultCount: 30, defaultTimeMin: 20 };
    expect(initialDraft(quiz, null)).toMatchObject({ mode: 'exam', count: 30, timeMin: 20 });
    expect(
      initialDraft(quiz, {
        mode: 'practice',
        count: 40,
        timeMin: null,
        shuffleQuestions: false,
        shuffleOptions: true,
      }),
    ).toMatchObject({ mode: 'exam', count: 40, shuffleQuestions: false });
    expect(countChoices(quiz)).toEqual([20, 30, 40, 50, 60, 100, null]);
    expect(timeChoices(quiz)).toEqual([null, 15, 20, 30, 45, 60]);
  });
});

describe('setup: lọc thẻ / độ khó (F-46)', () => {
  const quiz = makeQuiz(0, 0, [
    q({ id: 'a', number: 1, tags: ['Chương 2', 'Ôn tập'], difficulty: 1 }),
    q({ id: 'b', number: 2, tags: ['Chương 1'], difficulty: 3 }),
    q({ id: 'c', number: 3, tags: ['Ôn tập'], difficulty: null }),
  ]);

  it('quizTags không trùng, sắp kiểu tiếng Việt; quizHasDifficulty', () => {
    expect(quizTags(quiz)).toEqual(['Chương 1', 'Chương 2', 'Ôn tập']);
    expect(quizHasDifficulty(quiz)).toBe(true);
    expect(quizHasDifficulty(makeQuiz(3, 0))).toBe(false);
    expect(quizTags(makeQuiz(3, 0))).toEqual([]);
  });

  it('draftToConfig chỉ chép thẻ / độ khó khi có chọn; lọc đúng câu', () => {
    const none = draftToConfig(draft(), quiz);
    expect(none).not.toHaveProperty('tags');
    expect(none).not.toHaveProperty('difficulties');
    expect(plannedCount(quiz, none)).toBe(3);
    const byTag = draftToConfig(draft({ tags: ['Ôn tập'] }), quiz);
    expect(byTag.tags).toEqual(['Ôn tập']);
    expect(plannedCount(quiz, byTag)).toBe(2);
    // Câu chưa đặt độ khó không vào khi đang lọc độ khó.
    const byLevel = draftToConfig(draft({ difficulties: [1, 2] }), quiz);
    expect(plannedCount(quiz, byLevel)).toBe(1);
    expect(
      plannedCount(quiz, draftToConfig(draft({ tags: ['Chương 1'], difficulties: [1] }), quiz)),
    ).toBe(0);
  });

  it('toggleValue thêm / bỏ', () => {
    expect(toggleValue([1, 2], 2)).toEqual([1]);
    expect(toggleValue<1 | 2 | 3>([1], 3)).toEqual([1, 3]);
  });

  it('initialDraft không lọc thẻ / độ khó', () => {
    expect(initialDraft(quiz, null)).toMatchObject({ tags: [], difficulties: [] });
  });
});

describe('util', () => {
  it('formatDuration', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(75)).toBe('01:15');
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('isPlainText chỉ nhận chuỗi không có cú pháp Markdown', () => {
    expect(isPlainText('Vật chất là gì (theo Lênin)?')).toBe(true);
    expect(isPlainText('**đậm**')).toBe(false);
    expect(isPlainText('$x^2$')).toBe(false);
    expect(isPlainText('- gạch đầu dòng')).toBe(false);
    expect(isPlainText('Xem https://example.com')).toBe(false);
    expect(isPlainText('dòng 1\ndòng 2')).toBe(false);
  });

  it('localDateStamp theo giờ máy, không theo UTC', () => {
    // 00:30 ngày 2/1 giờ địa phương: toISOString ở múi giờ dương sẽ ra ngày 1/1
    expect(localDateStamp(new Date(2026, 0, 2, 0, 30))).toBe('2026-01-02');
    expect(localDateStamp(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('parsePositiveInt', () => {
    expect(parsePositiveInt(' 12 ')).toBe(12);
    expect(parsePositiveInt('0')).toBeNull();
    expect(parsePositiveInt('1.5')).toBeNull();
    expect(parsePositiveInt('')).toBeNull();
  });
});

describe('onlyIdsConfig (làm lại câu sai / đánh dấu / ôn tập đến hạn)', () => {
  it('giữ chế độ, thời gian, trộn; bỏ phần, khoảng, số câu, thẻ, độ khó', () => {
    const quiz = makeQuiz(5, 3, [q({ id: 'x', section_id: 's1', number: 9, tags: ['t'] })]);
    const d = draft({
      mode: 'exam',
      timeMin: 15,
      sectionIds: ['s2'],
      rangeFrom: '2',
      rangeTo: '3',
      count: 20,
      tags: ['t'],
      difficulties: [3],
      shuffleOptions: false,
    });
    const config = onlyIdsConfig(d, quiz, ['s1-1', 's2-2']);
    expect(config).toEqual({
      mode: 'exam',
      sectionIds: [],
      range: null,
      count: null,
      shuffleQuestions: true,
      shuffleOptions: false,
      timeLimitSec: 900,
      onlyQuestionIds: ['s1-1', 's2-2'],
    });
    // Số câu của phiên khớp số câu cho trước, dù bộ lọc thẻ / độ khó loại cả hai câu.
    expect(plannedCount(quiz, config)).toBe(2);
  });

  it('không giữ tham chiếu tới mảng id gốc', () => {
    const ids = ['s1-1'];
    const config = onlyIdsConfig(draft(), makeQuiz(2, 0), ids);
    ids.push('s1-2');
    expect(config.onlyQuestionIds).toEqual(['s1-1']);
  });
});

describe('cố định thời gian thi (D-68)', () => {
  it('fixedTimeMin: chỉ khi bật và có số phút', () => {
    const s = makeQuiz().settings;
    expect(fixedTimeMin({ ...s, timeLocked: true, defaultTimeMin: 45 })).toBe(45);
    expect(fixedTimeMin({ ...s, timeLocked: true, defaultTimeMin: null })).toBeNull();
    expect(fixedTimeMin({ ...s, timeLocked: false, defaultTimeMin: 45 })).toBeNull();
    expect(fixedTimeMin({ ...s, defaultTimeMin: 45 })).toBeNull();
  });

  it('withFixedTime: ghi đè thời gian của bài thi, không đụng luyện tập', () => {
    const quiz = makeQuiz();
    const settings = { ...quiz.settings, timeLocked: true, defaultTimeMin: 45 };
    const exam = draftToConfig(draft({ mode: 'exam', timeMin: 15 }), quiz);
    expect(withFixedTime(exam, settings).timeLimitSec).toBe(2700);
    expect(withFixedTime(exam, quiz.settings)).toBe(exam);
    const practice = draftToConfig(draft(), quiz);
    expect(withFixedTime(practice, settings)).toBe(practice);
  });
});
