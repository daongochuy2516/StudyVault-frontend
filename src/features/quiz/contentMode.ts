import type { LearnerContentMode } from '../../api/quizzes';
import type { StorageLike } from './engine';
import type { QuizMode } from './types';

/*
  Xin đúng chế độ get_quiz_content ngay từ lần đầu (D-51), khỏi tải đề hai lần:
  - Danh sách mục đã cho biết `settings.modes` (api/items.ts): theo đó.
  - Không có (quiz lưu offline): theo chế độ lần trước đã nhớ.
  - Chưa biết gì: xin `questions` (ai xem được cũng nhận, không đáp án); settings cho biết
    quiz có cho luyện tập không, có thì xin tiếp `practice`. Quiz chỉ thi không bao giờ bị xin
    `practice`.
  - Biết rồi mà quiz vừa bị đổi thành chỉ thi: server từ chối `practice`
    (forbidden, không lộ gì), trang đổi sang `questions` và ghi lại.
  Chế độ đã nhớ chỉ là gợi ý (không bí mật): localStorage, tối đa MODE_HINT_MAX quiz.
*/

export const MODE_HINT_KEY = 'sv:quiz-mode:v1';
export const MODE_HINT_MAX = 200;

type Hints = Record<string, LearnerContentMode>;

function read(storage: StorageLike): Hints {
  try {
    const raw = JSON.parse(storage.getItem(MODE_HINT_KEY) ?? '{}') as unknown;
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
    const out: Hints = {};
    for (const [id, mode] of Object.entries(raw)) {
      if (id !== '__proto__' && (mode === 'practice' || mode === 'questions')) out[id] = mode;
    }
    return out;
  } catch {
    return {};
  }
}

/** Chế độ đã ghi của quiz, null = chưa biết. */
export function readModeHint(storage: StorageLike, itemId: string): LearnerContentMode | null {
  const hints = read(storage);
  return Object.hasOwn(hints, itemId) ? hints[itemId]! : null;
}

/** Ghi chế độ của quiz (mới ghi lên cuối; quá MODE_HINT_MAX thì bỏ quiz ghi lâu nhất). */
export function writeModeHint(
  storage: StorageLike,
  itemId: string,
  mode: LearnerContentMode,
): void {
  const hints = read(storage);
  if (hints[itemId] === mode) return;
  delete hints[itemId];
  hints[itemId] = mode;
  const entries = Object.entries(hints).slice(-MODE_HINT_MAX);
  try {
    storage.setItem(MODE_HINT_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* hết dung lượng / bị chặn: chỉ mất gợi ý */
  }
}

/**
 * Chế độ xin lần đầu: người soạn luôn được `practice`; rồi theo `modes` của danh sách mục, theo gợi ý
 * đã nhớ; chưa biết thì `questions`.
 */
export function initialContentMode(
  storage: StorageLike,
  itemId: string,
  canEdit: boolean,
  modes?: readonly QuizMode[] | null,
): LearnerContentMode {
  if (canEdit) return 'practice';
  if (modes?.length) return modes.includes('practice') ? 'practice' : 'questions';
  return readModeHint(storage, itemId) ?? 'questions';
}
