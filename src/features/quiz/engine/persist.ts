// Lưu phiên dở (sv:quiz:{itemId}) và tiến độ của khách (sv:progress:v1) vào localStorage.
// Phiên dở ghi kèm chủ (`owner`: uid tài khoản hoặc 'guest'; bản cũ không có = 'guest'): người
// khác trên cùng máy không mở lại được phiên của người trước, "Xoá toàn bộ" của khách chỉ xoá
// phiên của khách.
// Nhận một đối tượng kiểu Storage để test dùng bộ nhớ trong. Dữ liệu hỏng không bao giờ ném lỗi:
// trả mặc định (người dùng sửa tay, bản cũ, trình duyệt chặn storage).

import { z } from 'zod';
import type { QuestionBase, QuizMode, QuizShape } from '../types';
import type { Choice } from './grade';
import { canShuffleOptions, remainingSec, SESSION_VERSION, type Session } from './session';

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SESSION_KEY_PREFIX = 'sv:quiz:';
export const PROGRESS_KEY = 'sv:progress:v1';
/** Chủ của phiên dở khi làm bài với tư cách khách (hoặc xem trước). */
export const GUEST_OWNER = 'guest';

export function sessionKey(itemId: string): string {
  return `${SESSION_KEY_PREFIX}${itemId}`;
}

/** localStorage của trình duyệt, null khi không có / bị chặn (Safari riêng tư). */
export function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Storage trong bộ nhớ (test, hoặc dự phòng khi trình duyệt chặn localStorage). */
export function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function readJson(storage: StorageLike, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    return raw === null ? undefined : (JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}

function writeJson(storage: StorageLike, key: string, value: unknown): boolean {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Hết dung lượng / bị chặn
    return false;
  }
}

function removeKey(storage: StorageLike, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Bỏ qua
  }
}

// ---- Phiên dở dang ----------------------------------------------------------------

const choiceSchema = z.union([z.string(), z.array(z.string())]);

const sessionSchema = z.object({
  version: z.literal(SESSION_VERSION),
  itemId: z.string().min(1),
  attemptId: z.uuid().optional(),
  seed: z.number().int().nonnegative(),
  config: z.object({
    mode: z.enum(['practice', 'exam']),
    sectionIds: z.array(z.string()),
    range: z.object({ from: z.number(), to: z.number() }).nullable(),
    count: z.number().nullable(),
    shuffleQuestions: z.boolean(),
    shuffleOptions: z.boolean(),
    timeLimitSec: z.number().nullable(),
    onlyQuestionIds: z.array(z.string()).optional(),
    tags: z.array(z.string()).optional(),
    difficulties: z.array(z.union([z.literal(1), z.literal(2), z.literal(3)])).optional(),
  }),
  startedAt: z.number(),
  questionOrder: z.array(z.string()),
  optionOrder: z.record(z.string(), z.array(z.string())),
  answers: z.record(z.string(), choiceSchema),
  checked: z.record(z.string(), z.boolean()),
  skipped: z.array(z.string()),
  flagged: z.array(z.string()),
  current: z.number().int(),
  finishedAt: z.number().nullable(),
  timedOut: z.boolean(),
  exam: z
    .object({
      status: z.enum(['open', 'pending', 'graded', 'failed']),
      sessionId: z.string().min(1).optional(),
      secret: z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .optional(),
      strict: z.boolean().optional(),
      sent: z.number().int().nonnegative().optional(),
      failure: z.string().optional(),
      grade: z
        .object({
          sessionId: z.string(),
          submittedAt: z.string(),
          correct: z.number().int(),
          wrong: z.number().int(),
          blank: z.number().int(),
          total: z.number().int(),
          scorePct: z.number(),
          durationS: z.number().nullable(),
          late: z.boolean(),
          timeUnverified: z.boolean(),
          autoSubmitted: z.boolean().optional(),
          reveal: z.boolean(),
          ok: z.record(z.string(), z.boolean().nullable()).optional(),
          perSection: z
            .array(
              z.object({
                sectionId: z.string(),
                correct: z.number().int(),
                wrong: z.number().int(),
                blank: z.number().int(),
                total: z.number().int(),
              }),
            )
            .optional(),
        })
        .optional(),
    })
    .optional(),
});

const savedSessionSchema = z.object({
  version: z.literal(SESSION_VERSION),
  savedAt: z.number(),
  owner: z.string().min(1).optional(),
  session: sessionSchema,
});

export interface SavedSession {
  version: typeof SESSION_VERSION;
  /** epoch ms lúc lưu: phiên không giới hạn giờ chỉ tính thời gian trang đang mở. */
  savedAt: number;
  /** uid tài khoản làm bài, hoặc GUEST_OWNER. Bản lưu cũ không có = khách. */
  owner?: string;
  session: Session;
}

/** Phiên đã lưu (JSON đã đọc); sai dạng → null. */
export function parseSavedSession(value: unknown): SavedSession | null {
  const r = savedSessionSchema.safeParse(value);
  return r.success ? r.data : null;
}

/**
 * Chủ của một giá trị phiên dở trong storage (chuỗi JSON thô): `owner`, thiếu = khách; JSON hỏng /
 * không phải phiên → null. Dùng để dọn phiên của tài khoản khác (auth/identitySweep).
 */
export function sessionOwnerOf(raw: string | null): string | null {
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || !('session' in parsed)) return null;
    const owner = (parsed as { owner?: unknown }).owner;
    return typeof owner === 'string' && owner !== '' ? owner : GUEST_OWNER;
  } catch {
    return null;
  }
}

export function saveSession(
  storage: StorageLike,
  session: Session,
  now: number = Date.now(),
  owner: string = GUEST_OWNER,
): boolean {
  const saved: SavedSession = { version: SESSION_VERSION, savedAt: now, owner, session };
  return writeJson(storage, sessionKey(session.itemId), saved);
}

/**
 * Đọc phiên đã lưu (chưa đối chiếu quiz; gọi restoreSession sau). Hỏng / sai mục / của người khác
 * (owner khác; bản cũ không có owner là của khách) → null.
 */
export function loadSession(
  storage: StorageLike,
  itemId: string,
  owner: string = GUEST_OWNER,
): SavedSession | null {
  const saved = parseSavedSession(readJson(storage, sessionKey(itemId)));
  if (!saved || saved.session.itemId !== itemId) return null;
  return (saved.owner ?? GUEST_OWNER) === owner ? saved : null;
}

/** Xoá phiên dở của `owner` (phiên của người khác cùng khoá thì giữ nguyên). */
export function clearSession(
  storage: StorageLike,
  itemId: string,
  owner: string = GUEST_OWNER,
): void {
  const key = sessionKey(itemId);
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return;
  }
  const current = sessionOwnerOf(raw);
  if (current === null || current === owner) removeKey(storage, key);
}

function uniq(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/** Đọc mảng trong record bằng thuộc tính riêng (khoá như "constructor" không lọt vào prototype). */
function ownList(record: Record<string, string[]>, key: string): string[] {
  return Object.hasOwn(record, key) ? (record[key] ?? []) : [];
}

/** Lựa chọn còn hợp lệ với câu hiện tại (đổi loại câu / xoá phương án), không thì null. */
function sanitizeChoice(q: QuestionBase, c: Choice): Choice | null {
  const optionIds = new Set(q.options.map((o) => o.id));
  switch (q.type) {
    case 'single':
    case 'true_false':
      return typeof c === 'string' && optionIds.has(c) ? c : null;
    case 'multiple': {
      const ids = uniq(typeof c === 'string' ? [c] : c).filter((id) => optionIds.has(id));
      return ids.length > 0 ? ids : null;
    }
    case 'short_text':
      return typeof c === 'string' && c.trim() !== '' ? c : null;
  }
}

function sameChoice(a: Choice, b: Choice): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/**
 * Đối chiếu phiên đã lưu với quiz hiện tại (có thể đã bị sửa):
 * câu bị xoá thì bỏ, phương án bị xoá thì gỡ khỏi thứ tự và khỏi lựa chọn, phương án mới thêm cuối.
 * Câu đã chấm mà lựa chọn bị đổi thì mở khoá cho làm lại. Không còn câu nào → null.
 * Câu chưa có đề (`hidden`, D-74): chưa biết phương án nên giữ nguyên, đối chiếu khi có đề.
 * Phiên không giới hạn giờ: dời startedAt để không tính khoảng thời gian trang bị đóng (như trietgk1);
 * thi có giờ thì đồng hồ vẫn chạy khi đóng trang.
 */
export function restoreSession(
  saved: SavedSession,
  quiz: QuizShape<QuestionBase>,
  now: number = Date.now(),
): Session | null {
  const old = saved.session;
  if (old.itemId !== quiz.item_id) return null;
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));

  const questionOrder: string[] = [];
  const seen = new Set<string>();
  // Câu đang đứng bị xoá thì sang câu còn lại kế tiếp
  let current = -1;
  old.questionOrder.forEach((qid, i) => {
    if (i === old.current) current = questionOrder.length;
    if (byId.has(qid) && !seen.has(qid)) {
      seen.add(qid);
      questionOrder.push(qid);
    }
  });
  if (questionOrder.length === 0) return null;
  current = current < 0 ? 0 : Math.min(current, questionOrder.length - 1);

  const kept = seen;
  const skipped = uniq(old.skipped).filter((id) => kept.has(id));
  const skippedSet = new Set(skipped);
  const optionOrder: Record<string, string[]> = {};
  const answers: Record<string, Choice> = {};
  const checked: Record<string, boolean> = {};

  for (const qid of questionOrder) {
    const q = byId.get(qid) as QuestionBase;
    if (q.hidden) {
      optionOrder[qid] = ownList(old.optionOrder, qid);
      if (Object.hasOwn(old.answers, qid)) answers[qid] = old.answers[qid]!;
      if (Object.hasOwn(old.checked, qid)) checked[qid] = old.checked[qid]!;
      continue;
    }
    const ids = q.options.map((o) => o.id);
    // Phiên không trộn phương án / câu khoá / loại không trộn: theo thứ tự gốc hiện tại
    if (old.config.shuffleOptions && canShuffleOptions(q)) {
      const idSet = new Set(ids);
      const prevOrder = uniq(ownList(old.optionOrder, qid)).filter((id) => idSet.has(id));
      const prevSet = new Set(prevOrder);
      optionOrder[qid] = [...prevOrder, ...ids.filter((id) => !prevSet.has(id))];
    } else {
      optionOrder[qid] = ids;
    }

    const prevChoice = Object.hasOwn(old.answers, qid) ? old.answers[qid] : undefined;
    // Đổi giữa câu có phương án và short_text: id phương án cũ không phải chữ đã gõ (và ngược lại)
    const hadOptions = ownList(old.optionOrder, qid).length > 0;
    const familyChanged = hadOptions === (q.type === 'short_text');
    const choice = prevChoice === undefined || familyChanged ? null : sanitizeChoice(q, prevChoice);
    if (choice !== null) answers[qid] = choice;

    if (Object.hasOwn(old.checked, qid) && old.checked[qid]) {
      const unchanged =
        prevChoice !== undefined && choice !== null && sameChoice(prevChoice, choice);
      const blankSkip = skippedSet.has(qid) && prevChoice === undefined;
      if (unchanged || blankSkip) checked[qid] = true;
    }
  }

  const untimed = remainingSec(old, now) === null;
  const startedAt =
    untimed && old.finishedAt === null
      ? now - Math.max(0, saved.savedAt - old.startedAt)
      : old.startedAt;

  return {
    ...old,
    startedAt,
    questionOrder,
    optionOrder,
    answers,
    checked,
    skipped: skipped.filter((id) => checked[id]),
    flagged: uniq(old.flagged).filter((id) => kept.has(id)),
    current,
  };
}

// ---- Tiến độ của khách -------------------------------------------------------------

export interface GuestPrefs {
  mode: QuizMode;
  /** null = tất cả. */
  count: number | null;
  /** null = không giới hạn. */
  timeMin: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

export const DEFAULT_GUEST_PREFS: GuestPrefs = {
  mode: 'practice',
  count: 40,
  timeMin: null,
  shuffleQuestions: true,
  shuffleOptions: true,
};

export interface GuestProgress {
  version: 1;
  /** itemId → id các câu từng làm sai. */
  wrong: Record<string, string[]>;
  /** null = đang dùng mặc định (chưa lưu tuỳ chọn nào). */
  prefs: GuestPrefs | null;
}

export function emptyProgress(): GuestProgress {
  return { version: 1, wrong: {}, prefs: null };
}

const idSchema = z.string().min(1).max(200);
const idListSchema = z.array(idSchema);
const wrongSchema = z.record(idSchema, idListSchema);
const prefsSchema = z.object({
  mode: z.enum(['practice', 'exam']),
  count: z.number().int().positive().nullable(),
  timeMin: z.number().positive().nullable(),
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
});

function cleanWrong(wrong: Record<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [itemId, ids] of Object.entries(wrong)) {
    const list = uniq(ids);
    if (list.length > 0) out[itemId] = list;
  }
  return out;
}

/** Đọc từng mục câu sai: mục nào hỏng thì bỏ mục đó, không mất cả tập. */
function lenientWrong(value: unknown): Record<string, string[]> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const out: Record<string, string[]> = {};
  for (const [itemId, ids] of Object.entries(value)) {
    if (itemId === '__proto__' || !idSchema.safeParse(itemId).success) continue;
    const list = idListSchema.safeParse(ids);
    if (list.success) out[itemId] = list.data;
  }
  return cleanWrong(out);
}

/** Đọc tiến độ; phần nào hỏng thì phần đó về mặc định. */
export function loadProgress(storage: StorageLike): GuestProgress {
  const raw = readJson(storage, PROGRESS_KEY);
  if (typeof raw !== 'object' || raw === null || (raw as { version?: unknown }).version !== 1) {
    return emptyProgress();
  }
  const r = raw as { wrong?: unknown; prefs?: unknown };
  const prefs = prefsSchema.safeParse(r.prefs);
  return {
    version: 1,
    wrong: lenientWrong(r.wrong),
    prefs: prefs.success ? prefs.data : null,
  };
}

export function saveProgress(storage: StorageLike, progress: GuestProgress): boolean {
  return writeJson(storage, PROGRESS_KEY, progress);
}

export function wrongIds(progress: GuestProgress, itemId: string): string[] {
  return ownList(progress.wrong, itemId);
}

function setWrong(progress: GuestProgress, itemId: string, ids: string[]): GuestProgress {
  const wrong = { ...progress.wrong };
  if (ids.length > 0) wrong[itemId] = ids;
  else delete wrong[itemId];
  return { ...progress, wrong };
}

export function addWrong(
  progress: GuestProgress,
  itemId: string,
  ids: readonly string[],
): GuestProgress {
  if (ids.length === 0) return progress;
  return setWrong(progress, itemId, uniq([...wrongIds(progress, itemId), ...ids]));
}

/** Bỏ các câu đã làm đúng khỏi tập câu sai. */
export function removeCorrect(
  progress: GuestProgress,
  itemId: string,
  ids: readonly string[],
): GuestProgress {
  if (ids.length === 0) return progress;
  const drop = new Set(ids);
  return setWrong(
    progress,
    itemId,
    wrongIds(progress, itemId).filter((id) => !drop.has(id)),
  );
}

/** Ghi kết quả một lượt: đúng thì bỏ khỏi tập sai, sai thì thêm (bỏ trống giữ nguyên, như trietgk1). */
export function applyResult(
  progress: GuestProgress,
  itemId: string,
  result: { correctIds: readonly string[]; wrongIds: readonly string[] },
): GuestProgress {
  return addWrong(removeCorrect(progress, itemId, result.correctIds), itemId, result.wrongIds);
}

/** Xoá tập câu sai của một mục, hoặc của tất cả khi không truyền itemId. */
export function resetWrong(progress: GuestProgress, itemId?: string): GuestProgress {
  if (itemId === undefined) return { ...progress, wrong: {} };
  return setWrong(progress, itemId, []);
}

/** Bỏ id câu không còn trong quiz (quiz bị sửa). */
export function pruneWrong(
  progress: GuestProgress,
  itemId: string,
  validIds: Iterable<string>,
): GuestProgress {
  const valid = new Set(validIds);
  const current = wrongIds(progress, itemId);
  const next = current.filter((id) => valid.has(id));
  return next.length === current.length ? progress : setWrong(progress, itemId, next);
}

export function setPrefs(progress: GuestProgress, prefs: GuestPrefs | null): GuestProgress {
  return { ...progress, prefs: prefs ? { ...prefs } : null };
}

export function resolvePrefs(progress: GuestProgress): GuestPrefs {
  // Trả bản sao: UI sửa nhầm cũng không hỏng hằng mặc định
  return { ...(progress.prefs ?? DEFAULT_GUEST_PREFS) };
}

// ---- Xuất / nhập sao lưu -----------------------------------------------------------

export const BACKUP_APP = 'studyvault';
export const BACKUP_KIND = 'guest-progress';

const backupSchema = z.object({
  app: z.literal(BACKUP_APP),
  kind: z.literal(BACKUP_KIND),
  version: z.literal(1),
  exportedAt: z.string().optional(),
  wrong: wrongSchema,
  prefs: prefsSchema.nullable().optional(),
});

export function exportProgress(progress: GuestProgress, now: Date = new Date()): string {
  return JSON.stringify(
    {
      app: BACKUP_APP,
      kind: BACKUP_KIND,
      version: 1,
      exportedAt: now.toISOString(),
      wrong: progress.wrong,
      prefs: progress.prefs,
    },
    null,
    2,
  );
}

export type ImportProgressResult =
  | { ok: true; progress: GuestProgress; added: number }
  | { ok: false; error: 'invalid_json' | 'invalid_format' };

/** Gộp file sao lưu vào tiến độ hiện có: câu sai hợp nhất, tuỳ chọn thay nếu file có. */
export function importProgress(current: GuestProgress, json: string): ImportProgressResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }
  const r = backupSchema.safeParse(data);
  if (!r.success) return { ok: false, error: 'invalid_format' };

  let progress = current;
  let added = 0;
  for (const [itemId, ids] of Object.entries(r.data.wrong)) {
    const before = wrongIds(progress, itemId).length;
    progress = addWrong(progress, itemId, ids);
    added += wrongIds(progress, itemId).length - before;
  }
  if (r.data.prefs) progress = setPrefs(progress, r.data.prefs);
  return { ok: true, progress, added };
}

// ---- Quản lý dung lượng ------------------------------------------------------------

/** Khoá thuộc dữ liệu làm bài của khách: phiên dở + tiến độ (đúng tập mà clearGuestData xoá). */
export function isGuestDataKey(key: string): boolean {
  return key.startsWith(SESSION_KEY_PREFIX) || key === PROGRESS_KEY;
}

function guestDataKeys(storage: StorageLike): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k || !isGuestDataKey(k)) continue;
    // Phiên dở của tài khoản (owner là uid) không phải dữ liệu của khách.
    if (k.startsWith(SESSION_KEY_PREFIX)) {
      const owner = sessionOwnerOf(storage.getItem(k));
      if (owner !== null && owner !== GUEST_OWNER) continue;
    }
    keys.push(k);
  }
  return keys;
}

/**
 * Ước lượng byte dữ liệu làm bài của khách (localStorage lưu UTF-16: 2 byte / ký tự). Chỉ đếm
 * các khoá "Xoá toàn bộ" sẽ xoá (L23): khoá khác của app (mục mở gần đây, nháp nhập) không tính.
 */
export function estimateBytes(storage: StorageLike): number {
  let chars = 0;
  try {
    for (const k of guestDataKeys(storage)) chars += k.length + (storage.getItem(k) ?? '').length;
  } catch {
    // Bị chặn: coi như 0
  }
  return chars * 2;
}

/** Xoá toàn bộ dữ liệu làm bài của khách (phiên dở + tiến độ). Trả số khoá đã xoá. */
export function clearGuestData(storage: StorageLike): number {
  let keys: string[];
  try {
    keys = guestDataKeys(storage);
  } catch {
    return 0;
  }
  for (const k of keys) removeKey(storage, k);
  return keys.length;
}
