// Các bước của trình nhập đề thi PDF (D-53, /admin/import/paper) và điều kiện vào từng bước. Bước hiện
// tại nằm trên URL (?step=); URL trỏ vào bước chưa vào được thì lùi về bước gần nhất vào được. Mỗi bước
// cần đủ điều kiện của mọi bước trước nó.
import type { TranslationKey } from '../../../i18n/vi';

export const PAPER_STEPS = [
  'target',
  'pdf',
  'prompt',
  'paste',
  'check',
  'preview',
  'save',
] as const;
export type PaperStep = (typeof PAPER_STEPS)[number];

export function parsePaperStep(raw: string | null): PaperStep | null {
  return PAPER_STEPS.find((s) => s === raw) ?? null;
}

export interface PaperStepState {
  /** Đã chọn đích (quiz có sẵn, hoặc không gian + tiêu đề + đường dẫn hợp lệ). */
  targetReady: boolean;
  /** Đã chọn file PDF và pdf.js đọc được số trang (file chỉ nằm trong bộ nhớ của tab). */
  hasPdf: boolean;
  batchCount: number;
  /** Ô dán còn chữ chưa thêm thành lô (sẽ tự thêm khi đi tiếp). */
  pendingPaste: boolean;
  questionCount: number;
  errorCount: number;
  /** Câu trùng số trong cùng phần: import_quiz từ chối, và không sửa tự động với bảng đáp án. */
  duplicateCount: number;
  /** Hai câu cùng nhãn trong một phần (W_KEY_LABEL_DUP): phiếu trả lời có hai dòng giống nhau. */
  labelDupCount: number;
  /**
   * File PDF còn trang đáp án (theo AI) mà người soạn chưa bỏ khỏi file và chưa xác nhận giữ lại
   * (W_KEY_ANSWER_PAGES): giao đề lúc này là lộ đáp án.
   */
  answerPagesOpen: boolean;
}

/** Lý do chưa vào được bước (khoá i18n), null = vào được. */
export function paperStepBlocker(step: PaperStep, s: PaperStepState): TranslationKey | null {
  const order = PAPER_STEPS.indexOf(step);
  const at = (name: PaperStep) => order >= PAPER_STEPS.indexOf(name);
  if (at('pdf') && !s.targetReady) return 'paperImport.guard.target';
  if (at('prompt') && !s.hasPdf) return 'paperImport.guard.pdf';
  if (at('check') && s.batchCount === 0 && !s.pendingPaste) return 'import.guard.paste';
  if (at('preview')) {
    if (s.questionCount === 0) return 'import.guard.noQuestions';
    if (s.errorCount > 0) return 'import.guard.errors';
  }
  if (at('save')) {
    if (s.duplicateCount > 0) return 'import.guard.duplicateNumbers';
    if (s.labelDupCount > 0) return 'paperImport.guard.labelDup';
    if (s.answerPagesOpen) return 'paperImport.guard.answerPages';
  }
  return null;
}

/** Bước sẽ hiện: bước yêu cầu nếu vào được, không thì bước gần nhất phía trước vào được. */
export function resolvePaperStep(requested: PaperStep | null, s: PaperStepState): PaperStep {
  const wanted = requested ?? 'target';
  for (let i = PAPER_STEPS.indexOf(wanted); i >= 0; i--) {
    const step = PAPER_STEPS[i];
    if (step && paperStepBlocker(step, s) === null) return step;
  }
  return 'target';
}

export function nextPaperStep(step: PaperStep): PaperStep | null {
  return PAPER_STEPS[PAPER_STEPS.indexOf(step) + 1] ?? null;
}

export function prevPaperStep(step: PaperStep): PaperStep | null {
  const i = PAPER_STEPS.indexOf(step);
  return i > 0 ? (PAPER_STEPS[i - 1] ?? null) : null;
}
