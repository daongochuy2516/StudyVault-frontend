// Dịch lỗi / cảnh báo của src/formats sang chữ hiển thị: vị trí ("Phần 1 · Câu 13 · Đáp án") và
// thông điệp. Module định dạng chỉ trả mã + đường dẫn (07-content-formats §1.5).
import {
  describeIssuePath,
  type FormatIssue,
  type IssueCode,
  type IssueField,
  type WarningCode,
} from '../../../formats';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { optionLetter } from './questionDraft';

const FIELD_KEYS: Record<IssueField, TranslationKey> = {
  format: 'quizAdmin.field.format',
  version: 'quizAdmin.field.version',
  title: 'quizAdmin.field.title',
  language: 'quizAdmin.field.language',
  sections: 'quizAdmin.field.sections',
  key: 'quizAdmin.field.key',
  description: 'quizAdmin.field.description',
  questions: 'quizAdmin.field.questions',
  n: 'quizAdmin.field.n',
  type: 'quizAdmin.field.type',
  stem: 'quizAdmin.field.stem',
  options: 'quizAdmin.field.options',
  answer: 'quizAdmin.field.answer',
  explanation: 'quizAdmin.field.explanation',
  lockOptions: 'quizAdmin.field.lockOptions',
  tags: 'quizAdmin.field.tags',
  difficulty: 'quizAdmin.field.difficulty',
  source: 'quizAdmin.field.source',
  confidence: 'quizAdmin.field.confidence',
  note: 'quizAdmin.field.note',
};

/** "Lô 2 · Phần 1 · Câu 13 · Phương án C"; '' khi lỗi thuộc cả tài liệu. */
export function issueLocation(issue: Pick<FormatIssue, 'path' | 'batch'>): string {
  const loc = describeIssuePath(issue.path);
  const parts: string[] = [];
  if (issue.batch !== null && issue.batch > 0) {
    parts.push(t('quizAdmin.loc.batch', { n: issue.batch + 1 }));
  }
  if (loc.section !== null) parts.push(t('quizAdmin.loc.section', { n: loc.section }));
  if (loc.question !== null) parts.push(t('quizAdmin.loc.question', { n: loc.question }));
  if (loc.field) {
    let field = t(FIELD_KEYS[loc.field]);
    if (loc.index !== null) {
      field += ` ${loc.field === 'options' ? optionLetter(loc.index - 1) : loc.index}`;
    }
    parts.push(field);
  }
  return parts.join(' · ');
}

/** Chỉ tên trường của lỗi ("Phương án C", "Đáp án"); '' khi lỗi thuộc cả câu / cả tài liệu. */
export function issueFieldText(issue: Pick<FormatIssue, 'path'>): string {
  const loc = describeIssuePath(issue.path);
  if (!loc.field) return '';
  let field = t(FIELD_KEYS[loc.field]);
  if (loc.index !== null) {
    field += ` ${loc.field === 'options' ? optionLetter(loc.index - 1) : loc.index}`;
  }
  return field;
}

const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);
const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));

/** Thông điệp tiếng Việt của một lỗi / cảnh báo (kèm tham số). */
export function issueMessage(issue: FormatIssue): string {
  const p = issue.params ?? {};
  switch (issue.code) {
    case 'E_JSON': {
      const pos = issue as FormatIssue & { line?: number; column?: number };
      return t('quizAdmin.issue.E_JSON', { line: num(pos.line), column: num(pos.column) });
    }
    case 'E_FORMAT':
      return t('quizAdmin.issue.E_FORMAT');
    case 'E_REQUIRED':
      return t('quizAdmin.issue.E_REQUIRED');
    case 'E_INVALID':
      return t('quizAdmin.issue.E_INVALID');
    case 'E_OPTIONS_COUNT':
      return t('quizAdmin.issue.E_OPTIONS_COUNT', {
        count: num(p.count),
        min: num(p.min),
        max: num(p.max),
      });
    case 'E_ANSWER_RANGE':
      return t('quizAdmin.issue.E_ANSWER_RANGE', {
        letter: str(p.letter),
        count: num(p.optionCount),
      });
    case 'E_ANSWER_TYPE': {
      if (p.reason === 'duplicate') {
        return t('quizAdmin.issue.E_ANSWER_DUP', { letter: str(p.letter) });
      }
      const expected =
        p.expected === 'letters'
          ? t('quizAdmin.issue.expected.letters')
          : p.expected === 'boolean'
            ? t('quizAdmin.issue.expected.boolean')
            : p.expected === 'strings'
              ? t('quizAdmin.issue.expected.strings')
              : t('quizAdmin.issue.expected.letter');
      return t('quizAdmin.issue.E_ANSWER_TYPE', { expected });
    }
    case 'E_EMPTY':
      return p.reason === 'normalized'
        ? t('quizAdmin.issue.E_EMPTY_NORMALIZED')
        : t('quizAdmin.issue.E_EMPTY');
    case 'E_LIMIT':
      return p.max !== undefined
        ? t('quizAdmin.issue.E_LIMIT_MAX', { max: num(p.max) })
        : t('quizAdmin.issue.E_LIMIT');
    case 'W_DUP_STEM':
      return p.existing
        ? t('quizAdmin.issue.W_DUP_STEM_EXISTING')
        : t('quizAdmin.issue.W_DUP_STEM', {
            section: num(p.section),
            question: num(p.question),
          });
    case 'W_DUP_OPTION':
      return t('quizAdmin.issue.W_DUP_OPTION', { other: optionLetter(num(p.other) - 1) });
    case 'W_NUMBER_GAP':
      return p.reason === 'duplicate'
        ? t('quizAdmin.issue.W_NUMBER_DUP', { n: num(p.n) })
        : t('quizAdmin.issue.W_NUMBER_GAP', { n: num(p.n), expected: num(p.expected) });
    case 'W_PREFIX':
      return t('quizAdmin.issue.W_PREFIX', { count: num(p.count) });
    case 'W_LOW_CONFIDENCE':
      return t('quizAdmin.issue.W_LOW_CONFIDENCE');
    case 'W_LOCK_SUGGEST':
      return t('quizAdmin.issue.W_LOCK_SUGGEST');
    case 'W_MISSING_ASSET':
      return t('quizAdmin.issue.W_MISSING_ASSET', { name: str(p.name) });
    case 'W_ANSWER_SKEW':
      return t('quizAdmin.issue.W_ANSWER_SKEW', {
        percent: num(p.percent),
        letter: str(p.letter),
        count: num(p.count),
        total: num(p.total),
      });
  }
}

/** Tiêu đề nhóm cảnh báo. */
export function warningGroupLabel(code: WarningCode): string {
  return t(`quizAdmin.warn.${code}` as const);
}

/** Gom cảnh báo theo mã, giữ thứ tự xuất hiện của mã. */
export function groupByCode<T extends { code: IssueCode }>(issues: readonly T[]) {
  const groups = new Map<IssueCode, T[]>();
  for (const i of issues) {
    const g = groups.get(i.code);
    if (g) g.push(i);
    else groups.set(i.code, [i]);
  }
  return [...groups.entries()].map(([code, items]) => ({ code, items }));
}
