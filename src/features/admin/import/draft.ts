// Bản nháp wizard "Nhập bằng AI" (08 §2): mẫu, tuỳ chọn, các lô đã dán, chỉnh sửa tại chỗ, quiz đích.
// Lưu localStorage theo phạm vi mở wizard (mục quiz / không gian / mới) để tải lại trang không mất.
// Dữ liệu đọc lại từ localStorage là dữ liệu ngoài: qua zod, hỏng thì bỏ.
import { z } from 'zod';
import { defaultOptions, getTemplate, type OptionValue, type TemplateId } from '../../../ai';
import { SVQF_LIMITS } from '../../../formats';
import type { StorageLike } from '../../quiz/engine';
import type { ImportQuestion } from '../../quiz/types';
import { WIZARD_MODES, type WizardMode } from './saveModes';

const L = SVQF_LIMITS;

export const DRAFT_VERSION = 1;
export const DRAFT_KEY_PREFIX = `sv:import:v${DRAFT_VERSION}:`;
/** Một lần dán tối đa 5 MB văn bản (08 §6). */
export const MAX_BATCH_CHARS = 5 * 1024 * 1024;
export const MAX_BATCHES = 100;

/** Một lần dán (có thể gồm nhiều khối ```json). `seq` tăng dần trong một bản nháp. */
export interface PastedBatch {
  id: string;
  text: string;
  seq: number;
}

/**
 * Sửa tại chỗ một câu (trình soạn, Sửa tự động). `qid` xem analyze.ts. `question: null` = đã xoá câu.
 * Lô dán SAU lần sửa mà thay đúng câu đó (key + n) thì bản dán mới thắng (so `seq`).
 */
export interface QuestionOverride {
  qid: string;
  question: ImportQuestion | null;
  seq: number;
}

export type TargetKind = 'existing' | 'new';

export interface WizardTarget {
  kind: TargetKind;
  spaceId: string | null;
  /** Quiz có sẵn (kind = existing). */
  itemId: string | null;
  /** Mục quiz mới (kind = new). */
  title: string;
  slug: string;
}

export interface WizardDraft {
  version: typeof DRAFT_VERSION;
  templateId: TemplateId | null;
  /** Giá trị thô từ form; dùng qua `resolveOptions` (sai / thiếu → mặc định). */
  options: Record<string, OptionValue>;
  batches: PastedBatch[];
  overrides: QuestionOverride[];
  target: WizardTarget;
  mode: WizardMode;
  seq: number;
}

// ---- Phạm vi ---------------------------------------------------------------------------------

/** Wizard mở từ đâu (?item= / ?space=); mỗi phạm vi một bản nháp. */
export type DraftScope = { kind: 'item'; id: string } | { kind: 'space'; id: string } | null;

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export function scopeFromParams(params: URLSearchParams): DraftScope {
  const item = params.get('item');
  if (item && ID_RE.test(item)) return { kind: 'item', id: item };
  const space = params.get('space');
  if (space && ID_RE.test(space)) return { kind: 'space', id: space };
  return null;
}

export function draftKey(scope: DraftScope): string {
  return `${DRAFT_KEY_PREFIX}${scope ? `${scope.kind}:${scope.id}` : 'new'}`;
}

// ---- Tạo / kiểm ---------------------------------------------------------------------------

export function emptyTarget(scope: DraftScope): WizardTarget {
  if (scope?.kind === 'item') {
    return { kind: 'existing', spaceId: null, itemId: scope.id, title: '', slug: '' };
  }
  return {
    kind: scope?.kind === 'space' ? 'new' : 'existing',
    spaceId: scope?.kind === 'space' ? scope.id : null,
    itemId: null,
    title: '',
    slug: '',
  };
}

export function emptyDraft(scope: DraftScope): WizardDraft {
  return {
    version: DRAFT_VERSION,
    templateId: null,
    options: {},
    batches: [],
    overrides: [],
    target: emptyTarget(scope),
    mode: 'append',
    seq: 0,
  };
}

const nullableText = (max: number) => z.string().max(max).nullable();

export const importQuestionSchema = z.object({
  number: z.number().int().min(1).max(L.number).nullable(),
  type: z.enum(['single', 'multiple', 'true_false', 'short_text']),
  stem_md: z.string().max(L.stem),
  options: z
    .array(z.object({ id: z.string().max(4), md: z.string().max(L.option) }))
    .max(L.maxOptions),
  answer: z.union([
    z.string().max(L.shortTextAnswer),
    z.array(z.string().max(L.shortTextAnswer)).max(L.shortTextAnswers),
  ]),
  explanation_md: nullableText(L.explanation),
  lock_options: z.boolean(),
  tags: z.array(z.string().max(L.tag)).max(L.tags),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
  source_ref: nullableText(L.source),
  flags: z.array(z.string().max(40)).max(10),
}) satisfies z.ZodType<ImportQuestion>;

const idText = z.string().regex(ID_RE).nullable();

const draftSchema = z.object({
  version: z.literal(DRAFT_VERSION),
  templateId: z
    .string()
    .nullable()
    .transform((id) => (id && getTemplate(id) ? (id as TemplateId) : null))
    .catch(null),
  options: z.record(z.string().max(64), z.union([z.string().max(500), z.number(), z.boolean()])),
  batches: z
    .array(
      z.object({
        id: z.string().min(1).max(32),
        text: z.string().max(MAX_BATCH_CHARS),
        seq: z.number().int().min(0),
      }),
    )
    .max(MAX_BATCHES),
  overrides: z.array(
    z.object({
      qid: z.string().min(1).max(200),
      question: importQuestionSchema.nullable(),
      seq: z.number().int().min(0),
    }),
  ),
  target: z.object({
    kind: z.enum(['existing', 'new']),
    spaceId: idText,
    itemId: idText,
    title: z.string().max(200),
    slug: z.string().max(80),
  }),
  mode: z.enum(WIZARD_MODES),
  seq: z.number().int().min(0),
});

/** Đọc bản nháp; không có / hỏng / khác version → bản nháp trống của phạm vi. Không bao giờ ném lỗi. */
export function loadDraft(storage: StorageLike | null, scope: DraftScope): WizardDraft {
  if (!storage) return emptyDraft(scope);
  try {
    const raw = storage.getItem(draftKey(scope));
    if (!raw) return emptyDraft(scope);
    const parsed = draftSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return emptyDraft(scope);
    const draft: WizardDraft = parsed.data;
    // Phạm vi mục quiz chỉ đặt đích lúc tạo bản nháp trống. Đích đã chọn (quiz khác, hoặc quiz mới
    // vừa tạo mà nhập lỗi) phải giữ nguyên khi tải lại; chỉ điền lại khi đích có sẵn còn trống.
    if (scope?.kind === 'item' && draft.target.kind === 'existing' && !draft.target.itemId) {
      draft.target = emptyTarget(scope);
    }
    return draft;
  } catch {
    return emptyDraft(scope);
  }
}

/** Bản nháp chưa có gì đáng giữ (khỏi ghi rác vào localStorage). */
export function isPristine(draft: WizardDraft): boolean {
  return draft.templateId === null && draft.batches.length === 0 && draft.overrides.length === 0;
}

/** Ghi bản nháp; false khi trình duyệt chặn / hết chỗ (bản nháp quá lớn). */
export function saveDraft(
  storage: StorageLike | null,
  scope: DraftScope,
  draft: WizardDraft,
): boolean {
  if (!storage) return false;
  try {
    if (isPristine(draft)) storage.removeItem(draftKey(scope));
    else storage.setItem(draftKey(scope), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(storage: StorageLike | null, scope: DraftScope): void {
  try {
    storage?.removeItem(draftKey(scope));
  } catch {
    // bị chặn: không có gì để xoá
  }
}

// ---- Thao tác (trả bản nháp mới) ---------------------------------------------------------

export function selectTemplate(draft: WizardDraft, id: TemplateId): WizardDraft {
  if (draft.templateId === id) return draft;
  const template = getTemplate(id);
  if (!template) return draft;
  return { ...draft, templateId: id, options: defaultOptions(template.options) };
}

export function setOption(draft: WizardDraft, key: string, value: OptionValue): WizardDraft {
  return { ...draft, options: { ...draft.options, [key]: value } };
}

export function resetOptions(draft: WizardDraft): WizardDraft {
  const template = draft.templateId ? getTemplate(draft.templateId) : undefined;
  return { ...draft, options: template ? defaultOptions(template.options) : {} };
}

export function addBatch(draft: WizardDraft, text: string): WizardDraft {
  const seq = draft.seq + 1;
  return { ...draft, seq, batches: [...draft.batches, { id: `b${seq}`, text, seq }] };
}

/** Xoá một lô và các chỉnh sửa gắn với chỗ lỗi trong lô đó. */
export function removeBatch(draft: WizardDraft, id: string): WizardDraft {
  const prefix = `err|${id}|`;
  return {
    ...draft,
    batches: draft.batches.filter((b) => b.id !== id),
    overrides: draft.overrides.filter((o) => !o.qid.startsWith(prefix)),
  };
}

/** Ghi các chỉnh sửa (một lần, cùng `seq`); chỉnh sửa cũ của cùng câu bị thay. */
export function setOverrides(
  draft: WizardDraft,
  changes: readonly { qid: string; question: ImportQuestion | null }[],
): WizardDraft {
  if (changes.length === 0) return draft;
  const seq = draft.seq + 1;
  const replaced = new Set(changes.map((c) => c.qid));
  return {
    ...draft,
    seq,
    overrides: [
      ...draft.overrides.filter((o) => !replaced.has(o.qid)),
      ...changes.map((c) => ({ qid: c.qid, question: c.question, seq })),
    ],
  };
}

export function setTarget(draft: WizardDraft, patch: Partial<WizardTarget>): WizardDraft {
  return { ...draft, target: { ...draft.target, ...patch } };
}

export function setMode(draft: WizardDraft, mode: WizardMode): WizardDraft {
  return { ...draft, mode };
}
