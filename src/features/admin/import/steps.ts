// Các bước của wizard "Nhập bằng AI" (08 §2) và điều kiện vào từng bước. Bước hiện tại nằm trên URL
// (?step=); URL trỏ vào bước chưa vào được thì lùi về bước gần nhất vào được.
import type { TranslationKey } from '../../../i18n/vi';

export const WIZARD_STEPS = [
  'template',
  'options',
  'prompt',
  'paste',
  'check',
  'preview',
  'save',
] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

export function parseStep(raw: string | null): WizardStep | null {
  return WIZARD_STEPS.find((s) => s === raw) ?? null;
}

export interface StepState {
  hasTemplate: boolean;
  batchCount: number;
  questionCount: number;
  errorCount: number;
  /** Câu trùng số trong cùng phần (W_NUMBER_GAP duplicate): import_quiz từ chối cả lô. */
  duplicateCount: number;
  /** Ô dán còn chữ chưa thêm thành lô (sẽ tự thêm khi đi tiếp). */
  pendingPaste: boolean;
  /**
   * Định dạng đang nhập (mặc định quiz). Bài học (SVLF, P4-21): `questionCount` là 1 khi đã đọc được
   * bài, 0 khi chưa.
   */
  format?: 'svqf' | 'svlf';
}

/** Lý do chưa vào được bước (khoá i18n), null = vào được. */
export function stepBlocker(step: WizardStep, s: StepState): TranslationKey | null {
  switch (step) {
    case 'template':
    case 'paste':
      // Dán kết quả không bắt buộc qua mẫu: dùng Claude Project thì dán thẳng.
      return null;
    case 'options':
    case 'prompt':
      return s.hasTemplate ? null : 'import.guard.template';
    case 'check':
      return s.batchCount > 0 || s.pendingPaste ? null : 'import.guard.paste';
    case 'preview':
    case 'save':
      if (s.questionCount === 0)
        return s.format === 'svlf' ? 'importLesson.guard.noLesson' : 'import.guard.noQuestions';
      if (s.errorCount > 0) return 'import.guard.errors';
      return step === 'save' && s.duplicateCount > 0 ? 'import.guard.duplicateNumbers' : null;
  }
}

/** Bước sẽ hiện: bước yêu cầu nếu vào được, không thì bước gần nhất phía trước vào được. */
export function resolveStep(requested: WizardStep | null, s: StepState): WizardStep {
  const wanted = requested ?? 'template';
  for (let i = WIZARD_STEPS.indexOf(wanted); i >= 0; i--) {
    const step = WIZARD_STEPS[i];
    if (step && stepBlocker(step, s) === null) return step;
  }
  return 'template';
}

export function nextStep(step: WizardStep): WizardStep | null {
  return WIZARD_STEPS[WIZARD_STEPS.indexOf(step) + 1] ?? null;
}

export function prevStep(step: WizardStep): WizardStep | null {
  const i = WIZARD_STEPS.indexOf(step);
  return i > 0 ? (WIZARD_STEPS[i - 1] ?? null) : null;
}
