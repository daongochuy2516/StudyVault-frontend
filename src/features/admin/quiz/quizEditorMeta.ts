// Hàm thuần của trang soạn quiz: tab / bộ lọc trên URL, xem trước đề dạng chữ thô, nhãn.
import type { BadgeTone } from '../../../components/ui';
import type { TranslationKey } from '../../../i18n/vi';
import { normalizeForSearch } from '../../../lib/text';
import type { QuestionType, QuizQuestion } from '../../quiz/types';

export type QuizEditorTab = 'questions' | 'settings' | 'io' | 'stats';
export const QUIZ_EDITOR_TABS: readonly QuizEditorTab[] = ['questions', 'settings', 'io', 'stats'];

export function toQuizEditorTab(value: string | null): QuizEditorTab {
  return value === 'settings' || value === 'io' || value === 'stats' ? value : 'questions';
}

export interface QuestionFilters {
  sectionId: string | null;
  flagged: boolean;
  q: string;
  type: QuestionType | null;
  /** Lọc theo một thẻ (?tag=). */
  tag: string | null;
}

export function parseQuestionFilters(params: URLSearchParams): QuestionFilters {
  const type = params.get('type');
  return {
    sectionId: params.get('section'),
    flagged: params.get('flagged') === '1',
    q: params.get('q') ?? '',
    type:
      type === 'single' || type === 'multiple' || type === 'true_false' || type === 'short_text'
        ? type
        : null,
    tag: params.get('tag') || null,
  };
}

/** Markdown → một dòng chữ thô để xem lướt (không render HTML). */
export function plainPreview(md: string, max = 140): string {
  const text = md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[`*_~#>|]/g, '')
    .replace(/\$+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * Chuỗi tìm kiếm (không dấu) của một câu: đề (bỏ ký hiệu Markdown để "cau mot" khớp "Câu **một**"),
 * phương án, thẻ. Tính một lần cho cả quiz (searchIndex) để gõ tìm trong 1000+ câu không giật.
 */
export function searchText(q: QuizQuestion): string {
  return [
    normalizeForSearch(plainPreview(q.stem_md, Infinity)),
    ...q.options.map((o) => normalizeForSearch(o.md)),
    ...q.tags.map((tag) => normalizeForSearch(tag)),
  ].join('\n');
}

export function searchIndex(questions: readonly QuizQuestion[]): ReadonlyMap<string, string> {
  return new Map(questions.map((q) => [q.id, searchText(q)]));
}

/** Câu khớp từ khoá (không dấu) ở đề, phương án, thẻ hoặc đúng số câu. */
export function matchesQuery(
  q: QuizQuestion,
  query: string,
  index?: ReadonlyMap<string, string>,
): boolean {
  const needle = normalizeForSearch(query);
  if (!needle) return true;
  if (/^\d+$/.test(needle) && q.number === Number(needle)) return true;
  return (index?.get(q.id) ?? searchText(q)).includes(needle);
}

export function filterQuestions(
  questions: readonly QuizQuestion[],
  filters: QuestionFilters,
  index?: ReadonlyMap<string, string>,
): QuizQuestion[] {
  return questions.filter(
    (q) =>
      (!filters.sectionId || q.section_id === filters.sectionId) &&
      (!filters.flagged || q.flags.length > 0) &&
      (!filters.type || q.type === filters.type) &&
      (!filters.tag || q.tags.includes(filters.tag)) &&
      matchesQuery(q, filters.q, index),
  );
}

export function questionTypeKey(type: QuestionType): TranslationKey {
  switch (type) {
    case 'single':
      return 'quizAdmin.type.single';
    case 'multiple':
      return 'quizAdmin.type.multiple';
    case 'true_false':
      return 'quizAdmin.type.true_false';
    case 'short_text':
      return 'quizAdmin.type.short_text';
  }
}

export function flagLabelKey(flag: string): TranslationKey | null {
  if (flag === 'ai_unsure') return 'quizAdmin.flag.ai_unsure';
  if (flag === 'duplicate') return 'quizAdmin.flag.duplicate';
  return null;
}

export function flagTone(flag: string): BadgeTone {
  return flag === 'duplicate' ? 'danger' : 'warning';
}

/** Chuẩn hoá một thẻ người dùng gõ: cắt khoảng trắng, gộp khoảng trắng giữa. */
export function cleanTag(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/** Tên file tải về an toàn từ slug mục. */
export function exportFileName(slug: string): string {
  return `${slug || 'quiz'}.svqf.json`;
}
