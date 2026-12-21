import { describe, expect, it } from 'vitest';
import { nextStep, parseStep, prevStep, resolveStep, stepBlocker, type StepState } from './steps';

const empty: StepState = {
  hasTemplate: false,
  batchCount: 0,
  questionCount: 0,
  errorCount: 0,
  duplicateCount: 0,
  pendingPaste: false,
};
const ready: StepState = {
  hasTemplate: true,
  batchCount: 2,
  questionCount: 10,
  errorCount: 0,
  duplicateCount: 0,
  pendingPaste: false,
};

describe('điều kiện vào bước', () => {
  it('chưa chọn mẫu: chỉ vào được bước chọn mẫu và bước dán', () => {
    expect(stepBlocker('template', empty)).toBeNull();
    expect(stepBlocker('paste', empty)).toBeNull();
    expect(stepBlocker('options', empty)).toBe('import.guard.template');
    expect(stepBlocker('prompt', empty)).toBe('import.guard.template');
    expect(stepBlocker('check', empty)).toBe('import.guard.paste');
  });

  it('xem trước và lưu cần câu hợp lệ và không còn lỗi', () => {
    expect(stepBlocker('preview', { ...ready, questionCount: 0 })).toBe('import.guard.noQuestions');
    expect(stepBlocker('save', { ...ready, errorCount: 1 })).toBe('import.guard.errors');
    expect(stepBlocker('save', ready)).toBeNull();
  });

  it('câu trùng số trong cùng phần chặn bước Lưu (import_quiz từ chối), không chặn Xem trước', () => {
    const dup = { ...ready, duplicateCount: 2 };
    expect(stepBlocker('save', dup)).toBe('import.guard.duplicateNumbers');
    expect(stepBlocker('preview', dup)).toBeNull();
    expect(resolveStep('save', dup)).toBe('preview');
  });

  it('ô dán còn chữ chưa thêm thì đi tiếp sang Kiểm tra được (sẽ tự thêm lô)', () => {
    expect(stepBlocker('check', { ...empty, pendingPaste: true })).toBeNull();
  });

  it('URL trỏ vào bước chưa vào được thì lùi về bước gần nhất vào được', () => {
    expect(resolveStep(null, empty)).toBe('template');
    expect(resolveStep(parseStep('save'), empty)).toBe('paste');
    expect(resolveStep(parseStep('save'), { ...ready, errorCount: 3 })).toBe('check');
    expect(resolveStep(parseStep('prompt'), empty)).toBe('template');
    expect(resolveStep(parseStep('xyz'), ready)).toBe('template');
    expect(resolveStep('preview', ready)).toBe('preview');
  });

  it('bước trước / sau', () => {
    expect(nextStep('template')).toBe('options');
    expect(nextStep('save')).toBeNull();
    expect(prevStep('template')).toBeNull();
    expect(prevStep('check')).toBe('paste');
  });
});
