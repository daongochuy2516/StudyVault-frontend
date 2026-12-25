import { describe, expect, it } from 'vitest';
import {
  bankMode,
  defaultExamAccountsOnly,
  modesOfKind,
  quizKind,
  quizPolicy,
  reviewDetail,
} from './policy';
import { DEFAULT_QUIZ_SETTINGS, type QuizMode, type QuizSettings } from './types';

function settings(modes: QuizMode[], extra: Partial<QuizSettings> = {}): QuizSettings {
  return { ...DEFAULT_QUIZ_SETTINGS, modes, ...extra };
}

describe('quizKind / modesOfKind', () => {
  it('đổi qua lại giữa modes và chế độ', () => {
    expect(quizKind(settings(['practice', 'exam']))).toBe('both');
    expect(quizKind(settings(['exam', 'practice']))).toBe('both');
    expect(quizKind(settings(['practice']))).toBe('practice');
    expect(quizKind(settings(['exam']))).toBe('exam');
    for (const kind of ['both', 'practice', 'exam'] as const)
      expect(quizKind({ modes: modesOfKind(kind) })).toBe(kind);
  });

  it('quiz chỉ thi mặc định chỉ tài khoản được thi', () => {
    expect(defaultExamAccountsOnly(['exam'])).toBe(true);
    expect(defaultExamAccountsOnly(['practice', 'exam'])).toBe(false);
    expect(defaultExamAccountsOnly(['practice'])).toBe(false);
  });
});

describe('quizPolicy', () => {
  it('cả hai: luyện tập được, tải bản có đáp án, có câu sai', () => {
    const p = quizPolicy(DEFAULT_QUIZ_SETTINGS);
    expect(p).toMatchObject({
      kind: 'both',
      practice: true,
      exam: true,
      secret: false,
      reveal: false,
      accountsOnly: false,
      contentMode: 'practice',
      tracksWrong: true,
    });
  });

  it('chỉ thi: quiz kín, người học tải bản không có đề, người soạn vẫn luyện tập được', () => {
    const s = settings(['exam'], { examAccountsOnly: true, showExplanationInExam: true });
    expect(quizPolicy(s)).toMatchObject({
      kind: 'exam',
      practice: false,
      exam: true,
      secret: true,
      reveal: true,
      accountsOnly: true,
      contentMode: 'setup',
      tracksWrong: false,
    });
    expect(quizPolicy(s, { canEdit: true })).toMatchObject({
      practice: true,
      secret: true,
      contentMode: 'practice',
      tracksWrong: false,
    });
  });

  it('chỉ luyện tập: không thi (trừ người soạn)', () => {
    expect(quizPolicy(settings(['practice'])).exam).toBe(false);
    expect(quizPolicy(settings(['practice']), { canEdit: true }).exam).toBe(true);
  });

  it('thiếu examAccountsOnly: suy theo chế độ như server (quiz_guest_allowed)', () => {
    expect(DEFAULT_QUIZ_SETTINGS.examAccountsOnly).toBeUndefined();
    // Quiz cho luyện tập: khách được thi.
    expect(quizPolicy(settings(['practice', 'exam'])).accountsOnly).toBe(false);
    expect(quizPolicy(settings(['practice'])).accountsOnly).toBe(false);
    // Quiz chỉ thi (đề PDF): chỉ tài khoản (chủ dự án 2026-12-21), kể cả khi tải bằng get_quiz cũ.
    expect(quizPolicy(settings(['exam'])).accountsOnly).toBe(true);
    // Ghi rõ thì theo giá trị ghi.
    expect(quizPolicy(settings(['exam'], { examAccountsOnly: false })).accountsOnly).toBe(false);
    expect(
      quizPolicy(settings(['practice', 'exam'], { examAccountsOnly: true })).accountsOnly,
    ).toBe(true);
  });
});

describe('bankMode', () => {
  const idle = { examInProgress: false };
  it('đang thi dở luôn khoá', () => {
    expect(bankMode(quizPolicy(settings(['practice'])), { examInProgress: true })).toBe('locked');
    expect(
      bankMode(quizPolicy(DEFAULT_QUIZ_SETTINGS, { canEdit: true }), { examInProgress: true }),
    ).toBe('locked');
  });

  it('quiz chỉ thi: người học không có kho, kể cả bật openBank / xem đáp án hay đang thi dở', () => {
    for (const extra of [
      {},
      { openBank: true },
      { showExplanationInExam: true },
      { openBank: true, showExplanationInExam: true },
    ]) {
      const policy = quizPolicy(settings(['exam'], extra));
      expect(policy.bank).toBe(false);
      expect(bankMode(policy, idle)).toBe('off');
      expect(bankMode(policy, { examInProgress: true })).toBe('off');
    }
    expect(quizPolicy(settings(['exam']), { canEdit: true }).bank).toBe(true);
    expect(quizPolicy(settings(['practice'])).bank).toBe(true);
    expect(quizPolicy(DEFAULT_QUIZ_SETTINGS).bank).toBe(true);
  });

  it('chỉ luyện tập và người soạn: đủ đáp án', () => {
    expect(bankMode(quizPolicy(settings(['practice'])), idle)).toBe('full');
    expect(bankMode(quizPolicy(settings(['exam']), { canEdit: true }), idle)).toBe('full');
  });

  it('openBank: quiz cả hai mở đủ kho cho người học; đang thi dở vẫn khoá', () => {
    const both = quizPolicy(settings(['practice', 'exam'], { openBank: true }));
    expect(bankMode(both, idle)).toBe('full');
    expect(bankMode(both, { examInProgress: true })).toBe('locked');
    expect(bankMode(quizPolicy(settings(['practice', 'exam'], { openBank: false })), idle)).toBe(
      'questions',
    );
  });

  it('cả hai theo công tắc', () => {
    const modes: QuizMode[] = ['practice', 'exam'];
    expect(bankMode(quizPolicy(settings(modes)), idle)).toBe('questions');
    expect(bankMode(quizPolicy(settings(modes, { showExplanationInExam: true })), idle)).toBe(
      'reveals',
    );
  });
});

describe('reviewDetail', () => {
  it('luyện tập luôn đủ; thi thử theo công tắc', () => {
    const off = quizPolicy(settings(['exam']));
    const on = quizPolicy(settings(['exam'], { showExplanationInExam: true }));
    expect(reviewDetail(off, 'practice')).toBe('full');
    expect(reviewDetail(off, 'exam')).toBe('choices');
    expect(reviewDetail(on, 'exam')).toBe('full');
  });
});
