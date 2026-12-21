// Bản nháp của trình soạn câu: chuyển qua lại với QuizQuestion / QuestionInput và kiểm lỗi giống
// trigger check_question_row (007_quizzes.sql). Giới hạn lấy từ SVQF_LIMITS để khỏi lệch với SQL.
import type { QuestionInput } from '../../../api/quizzes';
import {
  OPTION_IDS,
  OPTION_LETTERS,
  SVQF_LIMITS,
  TRUE_FALSE_OPTIONS,
  isShortTextAnswerEmpty,
} from '../../../formats/svqf';
import type { TranslationParams } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import type { QuestionType, QuizQuestion } from '../../quiz/types';

const L = SVQF_LIMITS;

/** Phương án đang soạn. `key` chỉ dùng trong trình soạn (React key, đáp án) để đổi thứ tự không lệch. */
export interface DraftOption {
  key: number;
  md: string;
}

export interface QuestionDraft {
  id: string | null;
  sectionId: string;
  /** Chuỗi ô nhập; rỗng = để server đánh số tiếp. */
  number: string;
  type: QuestionType;
  stem: string;
  /** Phương án của single / multiple (true_false dùng TRUE_FALSE_OPTIONS cố định). */
  options: DraftOption[];
  /** Khoá phương án đúng: single giữ tối đa một, multiple nhiều. */
  correct: number[];
  /** Đáp án câu Đúng/Sai: 'a' = Đúng, 'b' = Sai. */
  trueFalse: 'a' | 'b' | null;
  /** Các đáp án chấp nhận của short_text. */
  accepted: string[];
  explanation: string;
  tags: string[];
  difficulty: 1 | 2 | 3 | null;
  source: string;
  lock: boolean;
  flags: string[];
}

let nextKey = 1;
const newKey = () => nextKey++;

export function newOption(md = ''): DraftOption {
  return { key: newKey(), md };
}

export function emptyDraft(sectionId: string): QuestionDraft {
  return {
    id: null,
    sectionId,
    number: '',
    type: 'single',
    stem: '',
    options: [newOption(), newOption(), newOption(), newOption()],
    correct: [],
    trueFalse: null,
    accepted: [''],
    explanation: '',
    tags: [],
    difficulty: null,
    source: '',
    lock: false,
    flags: [],
  };
}

export function draftFromQuestion(q: QuizQuestion): QuestionDraft {
  const draft = emptyDraft(q.section_id);
  draft.id = q.id;
  // Câu chưa có số (dữ liệu nhập chưa lưu) mang number 0: để trống = đánh số tiếp.
  draft.number = q.number >= 1 ? String(q.number) : '';
  draft.type = q.type;
  draft.stem = q.stem_md;
  draft.explanation = q.explanation_md ?? '';
  draft.tags = [...q.tags];
  draft.difficulty = q.difficulty;
  draft.source = q.source_ref ?? '';
  draft.lock = q.lock_options;
  draft.flags = [...q.flags];
  const answers = Array.isArray(q.answer) ? q.answer : [q.answer];
  if (q.type === 'true_false') {
    draft.trueFalse = q.answer === 'a' || q.answer === 'b' ? q.answer : null;
  } else if (q.type === 'short_text') {
    draft.accepted = answers.length > 0 ? [...answers] : [''];
  } else {
    draft.options = q.options.map((o) => newOption(o.md));
    draft.correct = q.options
      .map((o, i) => (answers.includes(o.id) ? draft.options[i]?.key : undefined))
      .filter((k): k is number => k !== undefined);
    if (q.type === 'single') draft.correct = draft.correct.slice(0, 1);
  }
  return draft;
}

/** Đổi loại câu: giữ dữ liệu của từng loại để đổi qua đổi lại không mất; single chỉ giữ một đáp án. */
export function changeType(draft: QuestionDraft, type: QuestionType): QuestionDraft {
  if (type === draft.type) return draft;
  const next = { ...draft, type };
  if (type === 'single') next.correct = draft.correct.slice(0, 1);
  if (type === 'true_false' || type === 'short_text') next.lock = false;
  return next;
}

export function optionLetter(index: number): string {
  return OPTION_LETTERS[index] ?? String(index + 1);
}

// ---- Thao tác phương án (trả bản nháp mới) ---------------------------------------------------

export function addOption(draft: QuestionDraft): QuestionDraft {
  if (draft.options.length >= L.maxOptions) return draft;
  return { ...draft, options: [...draft.options, newOption()] };
}

export function removeOption(draft: QuestionDraft, key: number): QuestionDraft {
  if (draft.options.length <= L.minOptions) return draft;
  return {
    ...draft,
    options: draft.options.filter((o) => o.key !== key),
    correct: draft.correct.filter((k) => k !== key),
  };
}

export function moveOption(draft: QuestionDraft, key: number, dir: -1 | 1): QuestionDraft {
  const from = draft.options.findIndex((o) => o.key === key);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= draft.options.length) return draft;
  const options = [...draft.options];
  const [moved] = options.splice(from, 1);
  if (moved) options.splice(to, 0, moved);
  return { ...draft, options };
}

export function setOptionText(draft: QuestionDraft, key: number, md: string): QuestionDraft {
  return { ...draft, options: draft.options.map((o) => (o.key === key ? { ...o, md } : o)) };
}

export function toggleCorrect(draft: QuestionDraft, key: number): QuestionDraft {
  if (draft.type === 'single') return { ...draft, correct: [key] };
  const has = draft.correct.includes(key);
  return {
    ...draft,
    correct: has ? draft.correct.filter((k) => k !== key) : [...draft.correct, key],
  };
}

// ---- Kiểm lỗi --------------------------------------------------------------------------------

export interface DraftError {
  key: TranslationKey;
  params?: TranslationParams;
}

/**
 * Lỗi theo ô: 'stem', 'number', 'options', `option.<key>`, 'answer', `accepted.<i>`,
 * 'explanation', 'source', 'tags'. Rỗng = hợp lệ.
 */
export type DraftErrors = Record<string, DraftError>;

const tooLong = (max: number): DraftError => ({
  key: 'quizAdmin.validate.tooLong',
  params: { max },
});

const hasText = (s: string) => /\S/.test(s);

export function parseNumber(value: string): number | null | 'invalid' {
  const v = value.trim();
  if (v === '') return null;
  if (!/^\d+$/.test(v)) return 'invalid';
  const n = Number(v);
  return n >= 1 && n <= L.number ? n : 'invalid';
}

export function validateDraft(draft: QuestionDraft): DraftErrors {
  const e: DraftErrors = {};
  if (parseNumber(draft.number) === 'invalid') {
    e.number = { key: 'quizAdmin.validate.number', params: { max: L.number } };
  }
  if (!hasText(draft.stem)) e.stem = { key: 'quizAdmin.validate.stemRequired' };
  else if (draft.stem.length > L.stem) e.stem = tooLong(L.stem);

  if (draft.type === 'single' || draft.type === 'multiple') {
    const n = draft.options.length;
    if (n < L.minOptions || n > L.maxOptions) {
      e.options = {
        key: 'quizAdmin.validate.optionsCount',
        params: { min: L.minOptions, max: L.maxOptions },
      };
    }
    for (const o of draft.options) {
      if (!hasText(o.md)) e[`option.${o.key}`] = { key: 'quizAdmin.validate.optionEmpty' };
      else if (o.md.length > L.option) e[`option.${o.key}`] = tooLong(L.option);
    }
    const keys = new Set(draft.options.map((o) => o.key));
    const correct = draft.correct.filter((k) => keys.has(k));
    if (draft.type === 'single' && correct.length !== 1) {
      e.answer = { key: 'quizAdmin.validate.singleAnswer' };
    }
    if (draft.type === 'multiple' && correct.length < 1) {
      e.answer = { key: 'quizAdmin.validate.multipleAnswer' };
    }
  } else if (draft.type === 'true_false') {
    if (!draft.trueFalse) e.answer = { key: 'quizAdmin.validate.trueFalseAnswer' };
  } else {
    const filled = draft.accepted.filter(hasText);
    if (filled.length < 1) e.answer = { key: 'quizAdmin.validate.shortAnswer' };
    else if (filled.length > L.shortTextAnswers) {
      e.answer = { key: 'quizAdmin.validate.shortTooMany', params: { max: L.shortTextAnswers } };
    }
    draft.accepted.forEach((a, i) => {
      if (a.trim().length > L.shortTextAnswer) e[`accepted.${i}`] = tooLong(L.shortTextAnswer);
      // Có ký tự nhưng chuẩn hoá ra rỗng (chỉ dấu / khoảng trắng lạ): server từ chối (013).
      // Kiểm bản đã trim (draftToInput gửi a.trim()).
      else if (hasText(a) && isShortTextAnswerEmpty(a.trim())) {
        e[`accepted.${i}`] = { key: 'quizAdmin.validate.shortNormalizedEmpty' };
      }
    });
  }

  if (draft.explanation.length > L.explanation) e.explanation = tooLong(L.explanation);
  if (draft.source.trim().length > L.source) e.source = tooLong(L.source);
  if (draft.tags.length > L.tags) {
    e.tags = { key: 'quizAdmin.validate.tagsCount', params: { max: L.tags } };
  } else if (draft.tags.some((tag) => tag.length > L.tag)) e.tags = tooLong(L.tag);
  return e;
}

/** Bản nháp → dữ liệu gửi save_question. Gọi sau khi validateDraft rỗng. */
export function draftToInput(draft: QuestionDraft): QuestionInput {
  const number = parseNumber(draft.number);
  let options: { id: string; md: string }[] = [];
  let answer: string | string[];
  if (draft.type === 'true_false') {
    options = TRUE_FALSE_OPTIONS.map((o) => ({ ...o }));
    answer = draft.trueFalse ?? 'a';
  } else if (draft.type === 'short_text') {
    answer = [...new Set(draft.accepted.map((a) => a.trim()).filter((a) => a !== ''))];
  } else {
    options = draft.options.map((o, i) => ({ id: OPTION_IDS[i] ?? String(i), md: o.md.trim() }));
    const ids = draft.options
      .map((o, i) => (draft.correct.includes(o.key) ? OPTION_IDS[i] : undefined))
      .filter((id): id is (typeof OPTION_IDS)[number] => id !== undefined);
    answer = draft.type === 'single' ? (ids[0] ?? '') : ids;
  }
  const input: QuestionInput = {
    section_id: draft.sectionId,
    number: number === 'invalid' ? null : number,
    type: draft.type,
    stem_md: draft.stem.trim(),
    options,
    answer,
    explanation_md: hasText(draft.explanation) ? draft.explanation.trim() : null,
    lock_options: draft.type === 'single' || draft.type === 'multiple' ? draft.lock : false,
    tags: draft.tags,
    difficulty: draft.difficulty,
    source_ref: draft.source.trim() || null,
    flags: draft.flags,
  };
  if (draft.id) input.id = draft.id;
  return input;
}

/** So hai bản nháp theo dữ liệu sẽ gửi (bỏ qua key nội bộ) để biết có thay đổi chưa lưu. */
export function sameDraft(a: QuestionDraft, b: QuestionDraft): boolean {
  return JSON.stringify(draftToInput(a)) === JSON.stringify(draftToInput(b));
}
