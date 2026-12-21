import { describe, expect, it } from 'vitest';
import {
  PAPER_STEPS,
  nextPaperStep,
  paperStepBlocker,
  parsePaperStep,
  prevPaperStep,
  resolvePaperStep,
  type PaperStepState,
} from './paperSteps';

const ready: PaperStepState = {
  targetReady: true,
  hasPdf: true,
  batchCount: 1,
  pendingPaste: false,
  questionCount: 40,
  errorCount: 0,
  duplicateCount: 0,
  labelDupCount: 0,
  answerPagesOpen: false,
};

describe('paperSteps', () => {
  it('thứ tự bước và đọc ?step=', () => {
    expect(PAPER_STEPS).toEqual(['target', 'pdf', 'prompt', 'paste', 'check', 'preview', 'save']);
    expect(parsePaperStep('check')).toBe('check');
    expect(parsePaperStep('options')).toBeNull();
    expect(parsePaperStep(null)).toBeNull();
    expect(nextPaperStep('target')).toBe('pdf');
    expect(nextPaperStep('save')).toBeNull();
    expect(prevPaperStep('target')).toBeNull();
    expect(prevPaperStep('pdf')).toBe('target');
  });

  it('đủ điều kiện thì vào được mọi bước', () => {
    for (const step of PAPER_STEPS) expect(paperStepBlocker(step, ready)).toBeNull();
  });

  it('chưa chọn đích: chỉ vào được bước Chọn quiz', () => {
    const s = { ...ready, targetReady: false };
    expect(paperStepBlocker('target', s)).toBeNull();
    for (const step of PAPER_STEPS.slice(1)) {
      expect(paperStepBlocker(step, s)).toBe('paperImport.guard.target');
    }
  });

  it('chưa có file PDF (tải lại trang): từ bước Prompt trở đi bị chặn, kể cả khi đã dán', () => {
    const s = { ...ready, hasPdf: false };
    expect(paperStepBlocker('pdf', s)).toBeNull();
    expect(paperStepBlocker('prompt', s)).toBe('paperImport.guard.pdf');
    expect(paperStepBlocker('save', s)).toBe('paperImport.guard.pdf');
    expect(resolvePaperStep('save', s)).toBe('pdf');
  });

  it('chưa dán: Kiểm tra cần một lô hoặc chữ đang chờ trong ô dán', () => {
    const s = { ...ready, batchCount: 0, questionCount: 0 };
    expect(paperStepBlocker('paste', s)).toBeNull();
    expect(paperStepBlocker('check', s)).toBe('import.guard.paste');
    expect(paperStepBlocker('check', { ...s, pendingPaste: true })).toBeNull();
    expect(resolvePaperStep('preview', s)).toBe('paste');
  });

  it('lỗi / chưa có câu chặn Xem trước và Lưu', () => {
    expect(paperStepBlocker('preview', { ...ready, questionCount: 0 })).toBe(
      'import.guard.noQuestions',
    );
    expect(paperStepBlocker('preview', { ...ready, errorCount: 2 })).toBe('import.guard.errors');
    expect(resolvePaperStep('save', { ...ready, errorCount: 2 })).toBe('check');
  });

  it('trùng số, trùng nhãn, trang đáp án chỉ chặn bước Lưu', () => {
    const cases: [Partial<PaperStepState>, string][] = [
      [{ duplicateCount: 1 }, 'import.guard.duplicateNumbers'],
      [{ labelDupCount: 1 }, 'paperImport.guard.labelDup'],
      [{ answerPagesOpen: true }, 'paperImport.guard.answerPages'],
    ];
    for (const [patch, key] of cases) {
      const s = { ...ready, ...patch };
      expect(paperStepBlocker('preview', s)).toBeNull();
      expect(paperStepBlocker('save', s)).toBe(key);
      expect(resolvePaperStep('save', s)).toBe('preview');
    }
  });

  it('không yêu cầu bước nào thì về bước đầu', () => {
    expect(resolvePaperStep(null, ready)).toBe('target');
  });
});
