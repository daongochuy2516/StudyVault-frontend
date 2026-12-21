// Bản nháp của trình soạn bài học (P4-04): trường đang soạn, so với bản đã lưu, lưu tạm localStorage
// theo mục để tải lại trang / mất mạng không mất chữ. Dữ liệu đọc lại từ localStorage là dữ liệu
// ngoài: qua zod, hỏng thì bỏ.
import { z } from 'zod';
import type { Lesson, SaveLessonInput } from '../../../api/lessons';
import {
  computeToc,
  readingMinutes,
  SVLF_LAYOUTS,
  SVLF_LIMITS,
  type SvlfLayout,
} from '../../../formats/svlf';
import type { TranslationKey } from '../../../i18n/vi';
import type { StorageLike } from '../../quiz/engine';

export const LESSON_DRAFT_VERSION = 1;
export const LESSON_DRAFT_PREFIX = `sv:lesson-draft:v${LESSON_DRAFT_VERSION}:`;

/** Các trường người soạn sửa được (front matter + thân bài). */
export interface LessonFields {
  title: string;
  /** '' = không có mô tả (lưu thành null). */
  summary: string;
  tags: string[];
  layout: SvlfLayout;
  body: string;
}

export interface StoredLessonDraft {
  version: typeof LESSON_DRAFT_VERSION;
  itemId: string;
  /** updated_at của bản trên server mà bản nháp dựa vào (gửi làm base_updated_at). */
  baseUpdatedAt: string;
  /** Thời điểm ghi nháp (ms). */
  savedAt: number;
  fields: LessonFields;
}

export function draftStorageKey(itemId: string): string {
  return `${LESSON_DRAFT_PREFIX}${itemId}`;
}

export function fieldsFromLesson(
  lesson: Pick<Lesson, 'title' | 'summary' | 'tags' | 'layout' | 'body_md'>,
): LessonFields {
  return {
    title: lesson.title,
    summary: lesson.summary ?? '',
    tags: [...lesson.tags],
    layout: lesson.layout,
    body: lesson.body_md,
  };
}

function sameTags(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export function sameFields(a: LessonFields, b: LessonFields): boolean {
  return (
    a.title === b.title &&
    a.summary === b.summary &&
    a.layout === b.layout &&
    a.body === b.body &&
    sameTags(a.tags, b.tags)
  );
}

/** Có thay đổi cần lưu không (cùng phép so với `changedFields`, không tính mục lục). */
export function isDirty(saved: LessonFields, current: LessonFields): boolean {
  return (
    current.title.trim() !== saved.title.trim() ||
    current.summary.trim() !== saved.summary.trim() ||
    current.layout !== saved.layout ||
    current.body !== saved.body ||
    !sameTags(current.tags, saved.tags)
  );
}

/**
 * Payload save_lesson chỉ gồm trường đã đổi so với bản đã lưu. Đổi thân bài thì kèm `toc` +
 * `reading_minutes` tính ở client (P4-07, server chỉ kiểm hình dạng).
 */
export function changedFields(saved: LessonFields, current: LessonFields): SaveLessonInput {
  const out: SaveLessonInput = {};
  if (current.title.trim() !== saved.title.trim()) out.title = current.title.trim();
  if (current.summary.trim() !== saved.summary.trim()) out.summary = current.summary.trim() || null;
  if (!sameTags(current.tags, saved.tags)) out.tags = current.tags;
  if (current.layout !== saved.layout) out.layout = current.layout;
  if (current.body !== saved.body) {
    out.body_md = current.body;
    out.toc = computeToc(current.body);
    out.reading_minutes = readingMinutes(current.body);
  }
  return out;
}

export interface FieldErrors {
  title?: TranslationKey;
  summary?: TranslationKey;
  tags?: TranslationKey;
  body?: TranslationKey;
}

/** Lỗi chặn lưu (khớp kiểm của save_lesson / trigger lessons ở 009). */
export function validateFields(f: LessonFields): FieldErrors {
  const errors: FieldErrors = {};
  const title = f.title.trim();
  if (title === '') errors.title = 'lessonAdmin.error.titleRequired';
  else if (title.length > SVLF_LIMITS.title) errors.title = 'lessonAdmin.error.titleLong';
  if (f.summary.trim().length > SVLF_LIMITS.summary)
    errors.summary = 'lessonAdmin.error.summaryLong';
  if (
    f.tags.length > SVLF_LIMITS.tags ||
    f.tags.some((t) => t.trim() === '' || t.length > SVLF_LIMITS.tag)
  )
    errors.tags = 'lessonAdmin.error.tags';
  if (f.body.length > SVLF_LIMITS.body) errors.body = 'lessonAdmin.error.bodyLong';
  return errors;
}

export function hasErrors(e: FieldErrors): boolean {
  return Boolean(e.title ?? e.summary ?? e.tags ?? e.body);
}

const fieldsSchema = z.object({
  title: z.string().max(SVLF_LIMITS.title * 4),
  summary: z.string().max(SVLF_LIMITS.summary * 4),
  tags: z.array(z.string().max(SVLF_LIMITS.tag * 4)).max(SVLF_LIMITS.tags * 4),
  layout: z.enum(SVLF_LAYOUTS),
  body: z.string().max(SVLF_LIMITS.body * 2),
});

const draftSchema = z.object({
  version: z.literal(LESSON_DRAFT_VERSION),
  itemId: z.string().min(1).max(64),
  baseUpdatedAt: z.string().min(1).max(64),
  savedAt: z.number().int().min(0),
  fields: fieldsSchema,
});

/** Bản nháp đã lưu của mục; không có / hỏng / khác mục → null. Không bao giờ ném lỗi. */
export function loadLessonDraft(
  storage: StorageLike | null,
  itemId: string,
): StoredLessonDraft | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(draftStorageKey(itemId));
    if (!raw) return null;
    const parsed = draftSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.itemId !== itemId) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

/** Ghi bản nháp; false khi trình duyệt chặn / hết chỗ. */
export function saveLessonDraft(storage: StorageLike | null, draft: StoredLessonDraft): boolean {
  if (!storage) return false;
  try {
    storage.setItem(draftStorageKey(draft.itemId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearLessonDraft(storage: StorageLike | null, itemId: string): void {
  try {
    storage?.removeItem(draftStorageKey(itemId));
  } catch {
    // bị chặn: không có gì để xoá
  }
}

/**
 * Bản nháp đáng hỏi khôi phục: khác bản đang có trên server. Bản nháp trùng với server (đã lưu
 * xong, hoặc người khác lưu đúng nội dung đó) thì bỏ luôn.
 */
export function restorableDraft(
  draft: StoredLessonDraft | null,
  lesson: Pick<Lesson, 'title' | 'summary' | 'tags' | 'layout' | 'body_md'>,
): StoredLessonDraft | null {
  if (!draft) return null;
  return sameFields(draft.fields, fieldsFromLesson(lesson)) ? null : draft;
}

/** Số chữ (để hiện cạnh thời gian đọc). */
export function wordCount(body: string): number {
  return body.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
}
