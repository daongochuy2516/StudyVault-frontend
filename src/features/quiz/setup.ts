// Bản nháp của màn Thiết lập (P2-30) và cách đổi sang SessionConfig. Hàm thuần.
import { z } from 'zod';
import type { GuestPrefs, SessionConfig } from './engine';
import type { QuestionBase, QuizMode, QuizSettings, QuizShape } from './types';
import { parsePositiveInt } from './util';

type AnyQuiz = QuizShape<QuestionBase>;

/** Chế độ người xem được dùng (từ quizPolicy; người soạn được luyện tập cả quiz chỉ thi). */
export interface ModeRights {
  practice: boolean;
  exam: boolean;
}

export interface SetupDraft {
  /** Rỗng = tất cả phần. */
  sectionIds: string[];
  mode: QuizMode;
  /** null = tất cả. */
  count: number | null;
  /** Chuỗi ô nhập "Từ câu" / "Đến câu"; trống = mở. */
  rangeFrom: string;
  rangeTo: string;
  /** Thi thử; null = không giới hạn. */
  timeMin: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  /** Lọc theo thẻ (có ít nhất một thẻ trong danh sách); rỗng = mọi thẻ (F-46). */
  tags: string[];
  /** Lọc theo độ khó; rỗng = mọi mức (câu chưa đặt độ khó chỉ vào khi không lọc). */
  difficulties: (1 | 2 | 3)[];
}

/** L4: 20 / 40 / 50 / 60 / 100 / Tất cả; thêm số mặc định của quiz nếu khác. */
export function countChoices(quiz: AnyQuiz): (number | null)[] {
  const base = [20, 40, 50, 60, 100];
  const d = quiz.settings.defaultCount;
  if (d !== null && d > 0 && !base.includes(d)) base.push(d);
  return [...base.sort((a, b) => a - b), null];
}

/** L6: không giới hạn / 15 / 30 / 45 / 60 phút; thêm số mặc định của quiz nếu khác. */
export function timeChoices(quiz: AnyQuiz): (number | null)[] {
  const base = [15, 30, 45, 60];
  const d = quiz.settings.defaultTimeMin;
  if (d !== null && d > 0 && !base.includes(d)) base.push(d);
  return [null, ...base.sort((a, b) => a - b)];
}

/** Quiz cố định thời gian thi (D-68): số phút; null = người học tự chọn. Khớp quiz_fixed_time_s. */
export function fixedTimeMin(settings: QuizSettings): number | null {
  return settings.timeLocked === true ? settings.defaultTimeMin : null;
}

/** Cấu hình bài thi theo thời gian cố định của quiz (kể cả cấu hình lấy từ lượt trước). */
export function withFixedTime(config: SessionConfig, settings: QuizSettings): SessionConfig {
  const fixed = fixedTimeMin(settings);
  return config.mode === 'exam' && fixed !== null
    ? { ...config, timeLimitSec: fixed * 60 }
    : config;
}

/**
 * Chế độ hiện ở màn Thiết lập: theo quyền (`rights`) nếu có (có thể rỗng: khách gặp quiz chỉ thi chỉ
 * cho tài khoản), không thì theo cài đặt của quiz.
 */
export function allowedModes(quiz: AnyQuiz, rights?: ModeRights): QuizMode[] {
  if (rights) {
    const out: QuizMode[] = [];
    if (rights.practice) out.push('practice');
    if (rights.exam) out.push('exam');
    return out;
  }
  const modes = quiz.settings.modes.filter((m) => m === 'practice' || m === 'exam');
  return modes.length > 0 ? modes : ['practice', 'exam'];
}

/** Lần đầu: theo cài đặt của quiz; đã từng bắt đầu: theo tuỳ chọn khách đã lưu. */
export function initialDraft(
  quiz: AnyQuiz,
  prefs: GuestPrefs | null,
  rights?: ModeRights,
): SetupDraft {
  const modes = allowedModes(quiz, rights);
  const fallbackMode = modes[0] ?? 'practice';
  if (prefs) {
    return {
      sectionIds: [],
      mode: modes.includes(prefs.mode) ? prefs.mode : fallbackMode,
      count: prefs.count,
      rangeFrom: '',
      rangeTo: '',
      timeMin: prefs.timeMin ?? quiz.settings.defaultTimeMin,
      shuffleQuestions: prefs.shuffleQuestions,
      shuffleOptions: prefs.shuffleOptions,
      tags: [],
      difficulties: [],
    };
  }
  return {
    sectionIds: [],
    mode: fallbackMode,
    count: quiz.settings.defaultCount,
    rangeFrom: '',
    rangeTo: '',
    timeMin: quiz.settings.defaultTimeMin,
    shuffleQuestions: true,
    shuffleOptions: true,
    tags: [],
    difficulties: [],
  };
}

const draftSchema: z.ZodType<SetupDraft> = z.object({
  sectionIds: z.array(z.string()),
  mode: z.enum(['practice', 'exam']),
  count: z.number().nullable(),
  rangeFrom: z.string(),
  rangeTo: z.string(),
  timeMin: z.number().nullable(),
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
  tags: z.array(z.string()),
  difficulties: z.array(z.union([z.literal(1), z.literal(2), z.literal(3)])),
});

/**
 * Bản nháp của lần bấm Bắt đầu chưa có phản hồi (đọc từ máy): điền lại đúng như lúc bấm, để bấm lại sau
 * khi tải lại trang vào đúng phiên đó. Không có / hỏng / chế độ không còn được dùng → `fallback`.
 */
export function restoredDraft(
  saved: unknown,
  fallback: SetupDraft,
  quiz: AnyQuiz,
  rights?: ModeRights,
): SetupDraft {
  const parsed = draftSchema.safeParse(saved);
  return parsed.success && allowedModes(quiz, rights).includes(parsed.data.mode)
    ? parsed.data
    : fallback;
}

/**
 * Phần duy nhất đang được chọn (đã chọn đúng một phần, hoặc quiz chỉ có một phần có câu), null
 * khi nhiều phần. Số câu đánh lại từ 1 trong từng phần, nên khoảng "Từ câu – Đến câu" chỉ có
 * nghĩa với một phần (L5, như trietgk1).
 */
export function rangeSectionId(quiz: AnyQuiz, sectionIds: readonly string[]): string | null {
  const withQuestions = new Set(quiz.questions.map((q) => q.section_id));
  const [only] = sectionIds.length > 0 ? sectionIds : [...withQuestions];
  const count = sectionIds.length > 0 ? sectionIds.length : withQuestions.size;
  return count === 1 && only !== undefined && withQuestions.has(only) ? only : null;
}

export function draftToConfig(draft: SetupDraft, quiz: AnyQuiz): SessionConfig {
  // Nhiều phần: bỏ khoảng (ô nhập cũng ẩn), không lọc nhầm câu cùng số ở mọi phần.
  const single = rangeSectionId(quiz, draft.sectionIds) !== null;
  const from = single ? parsePositiveInt(draft.rangeFrom) : null;
  const to = single ? parsePositiveInt(draft.rangeTo) : null;
  return {
    mode: draft.mode,
    sectionIds: draft.sectionIds,
    // Một đầu trống → NaN: normalizeRange hiểu là để mở đầu đó.
    range: from === null && to === null ? null : { from: from ?? Number.NaN, to: to ?? Number.NaN },
    count: draft.count,
    shuffleQuestions: draft.shuffleQuestions,
    shuffleOptions: draft.shuffleOptions,
    timeLimitSec: draft.mode === 'exam' && draft.timeMin ? draft.timeMin * 60 : null,
    ...(draft.tags.length > 0 ? { tags: [...draft.tags] } : {}),
    ...(draft.difficulties.length > 0 ? { difficulties: [...draft.difficulties] } : {}),
  };
}

/**
 * Phiên chỉ gồm các câu cho trước (làm lại câu sai, câu đánh dấu, ôn tập đến hạn): giữ chế độ,
 * thời gian, trộn của bản nháp; bỏ phần, khoảng, số câu, thẻ, độ khó để số câu trên nút khớp với
 * số câu của phiên.
 */
export function onlyIdsConfig(
  draft: SetupDraft,
  quiz: AnyQuiz,
  ids: readonly string[],
): SessionConfig {
  const config = draftToConfig(draft, quiz);
  return {
    mode: config.mode,
    sectionIds: [],
    range: null,
    count: null,
    shuffleQuestions: config.shuffleQuestions,
    shuffleOptions: config.shuffleOptions,
    timeLimitSec: config.timeLimitSec,
    onlyQuestionIds: [...ids],
  };
}

export function draftToPrefs(draft: SetupDraft): GuestPrefs {
  return {
    mode: draft.mode,
    count: draft.count,
    timeMin: draft.timeMin,
    shuffleQuestions: draft.shuffleQuestions,
    shuffleOptions: draft.shuffleOptions,
  };
}

/** Bấm chip phần: đang "tất cả" thì chỉ chọn phần đó; bỏ chọn hết hoặc chọn đủ thì về "tất cả". */
export function toggleSection(selected: readonly string[], id: string, all: readonly string[]) {
  const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
  return next.length === 0 || all.every((x) => next.includes(x)) ? [] : next;
}

/** Các thẻ có trong quiz, không trùng, sắp theo kiểu tiếng Việt. */
export function quizTags(quiz: AnyQuiz): string[] {
  const set = new Set<string>();
  for (const q of quiz.questions) for (const tag of q.tags) if (tag.trim()) set.add(tag);
  return [...set].sort((a, b) => a.localeCompare(b, 'vi'));
}

/** Có câu nào được đặt độ khó không (không có thì ẩn bộ lọc độ khó). */
export function quizHasDifficulty(quiz: AnyQuiz): boolean {
  return quiz.questions.some((q) => q.difficulty !== null);
}

/** Bật / tắt một giá trị trong danh sách lọc (thẻ, độ khó). */
export function toggleValue<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}
