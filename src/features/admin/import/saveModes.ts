// Chế độ lưu của wizard "Nhập bằng AI" (08 §2 bước 7) và ảnh hưởng của từng chế độ lên quiz đích,
// tính đúng như import_quiz (007_quizzes.sql) để báo trước khi lưu. Hàm thuần.
import { SVQF_LIMITS } from '../../../formats';
import type { ImportMode, ImportPayload, QuizData } from '../../quiz/types';

const L = SVQF_LIMITS;

/** `new_section`: mọi phần lưu thành phần mới (đổi khoá nếu quiz đã có), gọi import_quiz `append`. */
export type WizardMode = ImportMode | 'new_section';

export const WIZARD_MODES = [
  'append',
  'new_section',
  'replace_section',
  'replace_all',
] as const satisfies readonly WizardMode[];

/** Chế độ gửi cho import_quiz. */
export function rpcMode(mode: WizardMode): ImportMode {
  return mode === 'new_section' ? 'append' : mode;
}

function freeKey(key: string, used: ReadonlySet<string>): string {
  if (!used.has(key)) return key;
  for (let i = 2; ; i++) {
    const suffix = `-${i}`;
    const candidate = key.slice(0, L.sectionKey - suffix.length).replace(/-+$/g, '') + suffix;
    if (!used.has(candidate)) return candidate;
  }
}

/** "Tạo phần mới": phần nào trùng khoá với quiz đích thì đổi sang khoá chưa dùng (p1 → p1-2…). */
export function toNewSections(payload: ImportPayload, quiz: QuizData): ImportPayload {
  const used = new Set(quiz.sections.map((s) => s.key));
  return {
    ...payload,
    sections: payload.sections.map((s) => {
      const key = freeKey(s.key, used);
      used.add(key);
      return key === s.key ? s : { ...s, key };
    }),
  };
}

/** Số câu đã có theo số, của từng phần (theo khoá) trong quiz đích. */
function existingNumbers(quiz: QuizData): Map<string, Set<number>> {
  const keyOf = new Map(quiz.sections.map((s) => [s.id, s.key]));
  const out = new Map<string, Set<number>>(quiz.sections.map((s) => [s.key, new Set<number>()]));
  for (const q of quiz.questions) {
    const key = keyOf.get(q.section_id);
    if (key !== undefined) out.get(key)?.add(q.number);
  }
  return out;
}

export interface AppendClash {
  key: string;
  title: string;
  /** Số câu trong dữ liệu mới trùng số với câu đang có của phần cùng khoá. */
  count: number;
}

/** Phần mà "Thêm vào" sẽ bị import_quiz từ chối (`number_conflict`): có số câu đã dùng. */
export function appendClashes(payload: ImportPayload, quiz: QuizData): AppendClash[] {
  const existing = existingNumbers(quiz);
  const out: AppendClash[] = [];
  for (const s of payload.sections) {
    const nums = existing.get(s.key);
    if (!nums) continue;
    const count = s.questions.filter((q) => q.number !== null && nums.has(q.number)).length;
    if (count > 0) out.push({ key: s.key, title: s.title, count });
  }
  return out;
}

export interface ReplaceImpact {
  /** Câu bị xoá vĩnh viễn. */
  deleted: number;
  /** Câu cùng số được sửa tại chỗ (giữ id, tiến độ người học). */
  updated: number;
  inserted: number;
  /** Phần đang có sẽ bị thay (cùng khoá). */
  matchedSections: number;
  /** Phần đang có bị xoá cả phần (replace_all, không có trong dữ liệu mới). */
  droppedSections: number;
}

/**
 * Ảnh hưởng của chế độ thay, như import_quiz: phần cùng khoá xoá câu có số không có trong dữ liệu
 * mới (câu chưa có số không giữ được câu nào), sửa tại chỗ câu cùng số; `replace_all` xoá thêm các
 * phần không có trong dữ liệu mới cùng mọi câu bên trong.
 */
export function replaceImpact(
  payload: ImportPayload,
  quiz: QuizData,
  mode: 'replace_section' | 'replace_all',
): ReplaceImpact {
  const existing = existingNumbers(quiz);
  const impact: ReplaceImpact = {
    deleted: 0,
    updated: 0,
    inserted: 0,
    matchedSections: 0,
    droppedSections: 0,
  };
  const keys = new Set(payload.sections.map((s) => s.key));
  for (const s of payload.sections) {
    const nums = existing.get(s.key);
    const incoming = new Set(s.questions.flatMap((q) => (q.number === null ? [] : [q.number])));
    if (!nums) {
      impact.inserted += s.questions.length;
      continue;
    }
    impact.matchedSections++;
    let kept = 0;
    for (const n of nums) {
      if (incoming.has(n)) kept++;
      else impact.deleted++;
    }
    impact.updated += kept;
    impact.inserted += s.questions.length - kept;
  }
  if (mode === 'replace_all') {
    for (const [key, nums] of existing) {
      if (keys.has(key)) continue;
      impact.droppedSections++;
      impact.deleted += nums.size;
    }
  }
  return impact;
}

/** Chi tiết `number_conflict` của import_quiz ("khoá#số") → phần, số; lạ thì null. */
export function parseNumberConflict(detail: string | undefined): { key: string; n: string } | null {
  const m = detail ? /^(.+)#(\d+)$/.exec(detail) : null;
  return m?.[1] && m[2] ? { key: m[1], n: m[2] } : null;
}
