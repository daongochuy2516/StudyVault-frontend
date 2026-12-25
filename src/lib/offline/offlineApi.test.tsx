import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SESSION_WAIT_MS,
  clearMyReveals,
  isUnreachable,
  offlineIdentity,
  readOfflineAccess,
  readOfflineLibrary,
  readQuizReveals,
  saveReveal,
  purgeSavedExamPapers,
  setOfflineCacheForTesting,
  setRevealCacheForTesting,
  useOfflineSignOutPurge,
} from '../../api/offline';
import { ApiError } from '../../api/errors';
import {
  OFFLINE_COPY_RECHECK_MS,
  getQuizWithOfflineCopy,
  readOfflineQuiz,
  useLearnerQuiz,
  type OfflineQuizContext,
} from '../../api/quizzes';
import { createFakeDb, type FakeResult } from '../../api/testing';
import { offlineCopyCachedAt } from './copies';
import { createQuizCache } from './quizCache';
import { createRevealStore } from './revealStore';
import { memoryStore } from './store';

// Tầng src/api của bản lưu offline (P6-20): danh tính phiên, ghi / đọc / xoá quanh get_quiz.

const fake = vi.hoisted(() => ({
  client: null as unknown,
  uid: null as string | null,
  /** getSession() treo (đang thử làm mới token hết hạn khi không tới được server). */
  hang: false,
  sessionCalls: 0,
  listeners: [] as ((event: AuthChangeEvent, session: Session | null) => void)[],
}));
vi.mock('../../api/client', () => ({ db: () => fake.client }));
vi.mock('../../api/auth', () => ({
  ensureSession: async () => {},
  getSession: () => {
    fake.sessionCalls++;
    if (fake.hang) return new Promise<never>(() => {});
    return Promise.resolve(fake.uid ? ({ user: { id: fake.uid } } as Session) : null);
  },
  onAuthChange: (cb: (event: AuthChangeEvent, session: Session | null) => void) => {
    fake.listeners.push(cb);
    return () => {
      fake.listeners = fake.listeners.filter((l) => l !== cb);
    };
  },
}));
vi.mock('../supabase', () => ({ supabase: { auth: { storageKey: 'sb-test-auth-token' } } }));

const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const ANON = '22222222-2222-4222-8222-222222222222';
const ITEM = '33333333-3333-4333-8333-333333333333';

const QUIZ = {
  item_id: ITEM,
  language: 'vi',
  settings: {
    modes: ['practice', 'exam'],
    defaultTimeMin: null,
    defaultCount: null,
    showExplanationInExam: false,
  },
  question_count: 1,
  updated_at: '2026-12-01T00:00:00Z',
  answers_included: true,
  assets: [],
  paper: null,
  sections: [{ id: 's1', key: 'p1', title: 'Phần 1', description: null, sort_order: 0 }],
  questions: [
    {
      id: 'q1',
      section_id: 's1',
      number: 1,
      type: 'single',
      stem_md: 'Câu 1',
      options: [
        { id: 'a', md: 'A' },
        { id: 'b', md: 'B' },
      ],
      answer: 'a',
      explanation_md: null,
      lock_options: false,
      tags: [],
      difficulty: null,
      source_ref: null,
      sort_order: 0,
      flags: [],
    },
  ],
};

const ACCESS = {
  space: {
    id: 'sp1',
    slug: 'kinh-te-vi-mo',
    title: 'Kinh tế vĩ mô',
    description_md: null,
    cover_path: null,
    accent: null,
    icon: null,
    visibility: 'password' as const,
    members_skip_password: false,
    listed: true,
    status: 'published' as const,
    published_at: null,
  },
  can_view: true,
  reason: 'ok' as const,
};

const CTX: OfflineQuizContext = {
  spaceSlug: 'kinh-te-vi-mo',
  itemSlug: 'trac-nghiem',
  title: 'Trắc nghiệm',
  summary: null,
  isDraft: false,
  access: ACCESS,
};

let store: ReturnType<typeof memoryStore>;

let rpcCalls = 0;
function server(result: () => FakeResult) {
  fake.client = createFakeDb({
    rpc: () => {
      rpcCalls++;
      return result();
    },
  }).client;
}

/** navigator.onLine giả (jsdom luôn true). */
function setBrowserOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
}
const OK = () => ({ data: QUIZ });
const OFFLINE = () => ({ error: { message: 'TypeError: Failed to fetch' } });
const NOT_FOUND = () => ({ error: { code: 'P0002', message: 'not_found' } });

/** Đợi lần ghi chạy nền (void) sau get_quiz xong. */
async function settle() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
}

beforeEach(() => {
  store = memoryStore();
  setOfflineCacheForTesting(createQuizCache(store));
  fake.uid = null;
  fake.hang = false;
  fake.sessionCalls = 0;
  fake.listeners = [];
  rpcCalls = 0;
  localStorage.clear();
});
afterEach(() => {
  setOfflineCacheForTesting(null);
  // Bỏ getter giả: navigator.onLine trở lại getter của Navigator.prototype.
  delete (navigator as { onLine?: boolean }).onLine;
  vi.useRealTimers();
});

describe('offlineIdentity', () => {
  it('uid phiên, không có phiên → guest', async () => {
    expect(await offlineIdentity()).toBe('guest');
    fake.uid = ANON;
    expect(await offlineIdentity()).toBe(ANON);
  });

  it('getSession null vì token hết hạn lúc mất mạng: dùng uid của phiên còn lưu trên máy', async () => {
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: ACCOUNT } }));
    expect(await offlineIdentity()).toBe(ACCOUNT);
    localStorage.setItem('sb-test-auth-token', '{hỏng');
    expect(await offlineIdentity()).toBe('guest');
  });

  it('trình duyệt báo offline: không chờ getSession (có thể treo ~25 s), dùng phiên lưu trên máy', async () => {
    fake.hang = true;
    setBrowserOnline(false);
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: ACCOUNT } }));
    expect(await offlineIdentity()).toBe(ACCOUNT);
    expect(fake.sessionCalls).toBe(0);
    localStorage.clear();
    expect(await offlineIdentity()).toBe('guest');
  });

  it('online mà getSession treo (server không tới được): hết thời gian chờ thì dùng phiên lưu', async () => {
    vi.useFakeTimers();
    fake.hang = true;
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: ANON } }));
    const pending = offlineIdentity();
    await vi.advanceTimersByTimeAsync(SESSION_WAIT_MS);
    expect(await pending).toBe(ANON);
  });
});

describe('isUnreachable', () => {
  const base = { data: undefined, error: null, isError: false, fetchStatus: 'idle' };

  it('có dữ liệu thì không bao giờ là mất mạng', () => {
    setBrowserOnline(false);
    expect(isUnreachable({ ...base, data: [], fetchStatus: 'fetching' })).toBe(false);
  });

  it('tạm dừng hoặc lỗi mạng', () => {
    expect(isUnreachable({ ...base, fetchStatus: 'paused' })).toBe(true);
    const error = new ApiError('network');
    expect(isUnreachable({ ...base, isError: true, error })).toBe(true);
    expect(isUnreachable({ ...base, isError: true, error: new ApiError('forbidden') })).toBe(false);
  });

  it('đang chạy lúc trình duyệt báo offline (postgrest-js còn đang tự thử lại GET): dùng bản lưu ngay', () => {
    expect(isUnreachable({ ...base, fetchStatus: 'fetching' })).toBe(false);
    setBrowserOnline(false);
    expect(isUnreachable({ ...base, fetchStatus: 'fetching' })).toBe(true);
  });
});

describe('getQuizWithOfflineCopy', () => {
  it('online: trả quiz và lưu dưới uid phiên; mất mạng: đọc lại bản đó, có đánh dấu', async () => {
    fake.uid = ANON;
    server(OK);
    const online = await getQuizWithOfflineCopy(ITEM, CTX);
    expect(offlineCopyCachedAt(online)).toBeNull();
    await settle();
    expect(store.dump()).toEqual({
      quizzes: [`${ANON}:${ITEM}`],
      access: [`${ANON}:kinh-te-vi-mo`],
    });

    server(OFFLINE);
    const copy = await getQuizWithOfflineCopy(ITEM, CTX);
    expect(copy.questions).toHaveLength(1);
    expect(offlineCopyCachedAt(copy)).toEqual(expect.any(Number));
    expect(await readOfflineAccess('Kinh-Te-Vi-Mo')).toMatchObject({ access: ACCESS });
  });

  it('người khác trên cùng máy (khách, tài khoản khác) không đọc được bản lưu', async () => {
    fake.uid = ANON;
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX);
    await settle();

    server(OFFLINE);
    fake.uid = null;
    await expect(getQuizWithOfflineCopy(ITEM, CTX)).rejects.toMatchObject({ code: 'network' });
    expect(await readOfflineAccess('kinh-te-vi-mo')).toBeNull();
    fake.uid = ACCOUNT;
    await expect(getQuizWithOfflineCopy(ITEM, CTX)).rejects.toMatchObject({ code: 'network' });
    expect(await readOfflineQuiz(ITEM)).toBeNull();
  });

  it('server từ chối (need_password → get_quiz not_found) thì xoá bản lưu', async () => {
    fake.uid = ANON;
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX);
    await settle();
    server(NOT_FOUND);
    await expect(getQuizWithOfflineCopy(ITEM, CTX)).rejects.toBeInstanceOf(ApiError);
    expect(store.dump()).toEqual({ quizzes: [], access: [] });
    server(OFFLINE);
    await expect(getQuizWithOfflineCopy(ITEM, CTX)).rejects.toMatchObject({ code: 'network' });
  });

  it('đã có dữ liệu trong bộ nhớ: lỗi mạng ném ra (TanStack giữ dữ liệu cũ)', async () => {
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX);
    await settle();
    server(OFFLINE);
    await expect(getQuizWithOfflineCopy(ITEM, CTX, 'practice', () => true)).rejects.toMatchObject({
      code: 'network',
    });
  });

  it('trình duyệt báo offline: không gọi get_quiz, đọc thẳng bản lưu; đã có dữ liệu thì ném lỗi mạng', async () => {
    fake.uid = ANON;
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX);
    await settle();
    expect(rpcCalls).toBe(1);
    const sessionCalls = fake.sessionCalls;

    fake.hang = true;
    setBrowserOnline(false);
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: ANON } }));
    const copy = await getQuizWithOfflineCopy(ITEM, CTX);
    expect(offlineCopyCachedAt(copy)).toEqual(expect.any(Number));
    await expect(getQuizWithOfflineCopy(ITEM, CTX, 'practice', () => true)).rejects.toMatchObject({
      code: 'network',
    });
    expect(rpcCalls).toBe(1);
    expect(fake.sessionCalls).toBe(sessionCalls);

    // Danh tính khác trên máy (phiên lưu là của người khác): không có bản lưu.
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: ACCOUNT } }));
    await expect(getQuizWithOfflineCopy(ITEM, CTX)).rejects.toMatchObject({ code: 'network' });
  });

  it('bản setup của quiz cho luyện tập không ghi đè bản practice; quiz chỉ thi thì lưu', async () => {
    fake.uid = ANON;
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX, 'practice');
    await settle();
    const sheet = { ...QUIZ, has_paper: false, paper_pages: null };
    // Hai query (dò settings + practice) cùng tải lại khi có mạng; bản setup về sau.
    server(() => ({ data: sheet }));
    await getQuizWithOfflineCopy(ITEM, CTX, 'setup');
    await settle();
    const copy = await readOfflineQuiz(ITEM);
    expect(copy?.answers_included).toBe(true);
    expect(copy?.questions[0]?.answer).toBe('a');

    // Quiz thành chỉ thi: bản setup thay bản cũ (không còn đề, đáp án trên máy).
    server(() => ({ data: { ...sheet, settings: { ...QUIZ.settings, modes: ['exam'] } } }));
    await getQuizWithOfflineCopy(ITEM, CTX, 'setup');
    await settle();
    const exam = await readOfflineQuiz(ITEM);
    expect(exam?.answers_included).toBe(false);
    expect(exam?.questions[0]).toMatchObject({
      answer: null,
      hidden: true,
      stem_md: '',
      options: [],
    });
    const raw = await store.get('quizzes', `${ANON}:${ITEM}`);
    expect(JSON.stringify(raw)).not.toContain(QUIZ.questions[0]!.stem_md);
  });

  it('quiz vừa thành chỉ thi (practice bị từ chối): xoá bản practice có đáp án, giữ bản setup', async () => {
    const REFUSED = () => ({
      error: { code: '42501', message: 'forbidden', details: 'mode_not_allowed:practice' },
    });
    fake.uid = ANON;
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX, 'practice');
    await settle();
    expect(store.dump().quizzes).toEqual([`${ANON}:${ITEM}`]);
    server(REFUSED);
    await expect(getQuizWithOfflineCopy(ITEM, CTX, 'practice')).rejects.toMatchObject({
      code: 'forbidden',
    });
    expect(store.dump().quizzes).toEqual([]);

    // Bản setup (không có đề) của quiz chỉ thi: lần dò practice cũ bị từ chối không xoá nó.
    const sheet = {
      ...QUIZ,
      settings: { ...QUIZ.settings, modes: ['exam'] },
      has_paper: false,
      paper_pages: null,
    };
    server(() => ({ data: sheet }));
    await getQuizWithOfflineCopy(ITEM, CTX, 'setup');
    await settle();
    server(REFUSED);
    await expect(getQuizWithOfflineCopy(ITEM, CTX, 'practice')).rejects.toMatchObject({
      code: 'forbidden',
    });
    expect((await readOfflineQuiz(ITEM))?.answers_included).toBe(false);
  });

  it('đề quiz chỉ thi do bản cũ lưu (questions): xoá của mọi danh tính, giữ bản practice', async () => {
    fake.uid = ANON;
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX);
    await settle();
    const rec = (await store.get('quizzes', `${ANON}:${ITEM}`)) as Record<string, unknown>;
    await store.put('quizzes', `${ACCOUNT}:de-thi`, { ...rec, mode: 'questions' });
    await store.put('quizzes', `${ANON}:de-thi`, { ...rec, mode: 'questions' });
    await purgeSavedExamPapers();
    expect(store.dump().quizzes).toEqual([`${ANON}:${ITEM}`]);
    // Tab cũ còn mở lưu lại sau lần dọn trước: lần mở app sau vẫn xoá.
    await store.put('quizzes', `${ANON}:de-thi`, { ...rec, mode: 'questions' });
    await purgeSavedExamPapers();
    expect(store.dump().quizzes).toEqual([`${ANON}:${ITEM}`]);
  });

  it('không lưu khi space_access không phải ok', async () => {
    server(OK);
    await getQuizWithOfflineCopy(ITEM, { ...CTX, access: { ...ACCESS, reason: 'need_password' } });
    await settle();
    expect(store.dump()).toEqual({ quizzes: [], access: [] });
  });

  it('bản lưu không qua được zod (hình dạng cũ) thì bỏ và xoá', async () => {
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX);
    await settle();
    const [key] = store.dump().quizzes;
    const rec = (await store.get('quizzes', key!)) as Record<string, unknown>;
    await store.put('quizzes', key!, { ...rec, quiz: { item_id: ITEM } });
    expect(await readOfflineQuiz(ITEM)).toBeNull();
    expect(store.dump().quizzes).toEqual([]);
  });
});

describe('saveReveal / clearMyReveals', () => {
  const REVEAL = {
    quizId: ITEM,
    sessionId: 's1',
    reveal: true,
    key: [{ q: 'q1', answer: 'a', explanation_md: 'Lời giải' }],
    assets: [],
  };
  beforeEach(() => setRevealCacheForTesting(createRevealStore(store)));
  afterEach(() => setRevealCacheForTesting(null));

  it('đăng xuất giữa lúc chấm: không ghi đáp án của tài khoản vào ngăn guest', async () => {
    fake.uid = ACCOUNT;
    const started = offlineIdentity();
    fake.uid = null;
    await saveReveal(REVEAL, started);
    expect(await readQuizReveals(ITEM)).toEqual([]);
    expect(store.dump().reveals ?? []).toEqual([]);
  });

  it('cùng danh tính: ghi bình thường; clearMyReveals xoá bản của danh tính hiện tại', async () => {
    fake.uid = null;
    await saveReveal(REVEAL, offlineIdentity());
    expect((await readQuizReveals(ITEM)).map((r) => r.sessionId)).toEqual(['s1']);
    await clearMyReveals();
    expect(await readQuizReveals(ITEM)).toEqual([]);
  });
});

describe('readOfflineLibrary', () => {
  it('chỉ liệt kê quiz đã lưu của danh tính hiện tại', async () => {
    fake.uid = ANON;
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX);
    await settle();
    expect(await readOfflineLibrary()).toEqual([
      expect.objectContaining({
        access: ACCESS,
        items: [expect.objectContaining({ itemId: ITEM, itemSlug: 'trac-nghiem' })],
      }),
    ]);
    fake.uid = ACCOUNT;
    expect(await readOfflineLibrary()).toEqual([]);
  });
});

describe('useQuiz với bản lưu (review W11: bản lưu không được kẹt sau khi có mạng lại)', () => {
  function wrapper(client: QueryClient) {
    return ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  }

  async function seedCopy() {
    fake.uid = ANON;
    server(OK);
    await getQuizWithOfflineCopy(ITEM, CTX);
    await settle();
  }

  it('bản lưu luôn coi là cũ: có mạng lại (refetchOnReconnect) là lấy bản mới, dải báo biến mất', async () => {
    await seedCopy();
    server(OFFLINE);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useLearnerQuiz(ITEM, 'practice', CTX), {
      wrapper: wrapper(client),
    });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(offlineCopyCachedAt(result.current.data)).not.toBeNull();
    expect(result.current.isStale).toBe(true);

    server(OK);
    const before = rpcCalls;
    const { onlineManager } = await import('@tanstack/react-query');
    act(() => onlineManager.setOnline(false));
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(rpcCalls).toBeGreaterThan(before));
    await waitFor(() => expect(offlineCopyCachedAt(result.current.data)).toBeNull());
    expect(result.current.data?.item_id).toBe(ITEM);
    // Bản online: lại có staleTime 60 s như thường.
    expect(result.current.isStale).toBe(false);
  });

  it('server chết mà trình duyệt vẫn báo online: cứ 30 giây hỏi lại, tới được là thay bản lưu', async () => {
    await seedCopy();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    server(OFFLINE);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useLearnerQuiz(ITEM, 'practice', CTX), {
      wrapper: wrapper(client),
    });
    await vi.advanceTimersByTimeAsync(100);
    expect(offlineCopyCachedAt(result.current.data)).not.toBeNull();

    // Vẫn không tới được: giữ bản lưu (không thay bằng màn lỗi).
    await vi.advanceTimersByTimeAsync(OFFLINE_COPY_RECHECK_MS);
    expect(offlineCopyCachedAt(result.current.data)).not.toBeNull();

    server(OK);
    await vi.advanceTimersByTimeAsync(OFFLINE_COPY_RECHECK_MS);
    expect(result.current.data).toBeDefined();
    expect(offlineCopyCachedAt(result.current.data)).toBeNull();
    const calls = rpcCalls;
    // Đã là bản online: thôi hỏi lại theo chu kỳ.
    await vi.advanceTimersByTimeAsync(OFFLINE_COPY_RECHECK_MS * 3);
    expect(rpcCalls).toBe(calls);
  });
});

describe('useOfflineSignOutPurge', () => {
  function emit(event: AuthChangeEvent, uid: string | null) {
    const session = uid ? ({ user: { id: uid } } as Session) : null;
    for (const l of fake.listeners) l(event, session);
  }

  it('đăng xuất xoá bản lưu của phiên vừa kết thúc, giữ bản của người khác', async () => {
    const cache = createQuizCache(store);
    const save = (identity: string) =>
      cache.save({
        identity,
        itemId: ITEM,
        itemSlug: 'trac-nghiem',
        spaceSlug: 'kinh-te-vi-mo',
        title: 'x',
        summary: null,
        isDraft: false,
        mode: 'practice',
        quiz: QUIZ,
        quizUpdatedAt: QUIZ.updated_at,
        spaceAccess: ACCESS,
      });
    await save(ACCOUNT);
    await save('guest');
    const { unmount } = renderHook(() => useOfflineSignOutPurge());
    emit('INITIAL_SESSION', ACCOUNT);
    emit('TOKEN_REFRESHED', ACCOUNT);
    await settle();
    expect(store.dump().quizzes).toHaveLength(2);
    emit('SIGNED_OUT', null);
    await settle();
    expect(store.dump().quizzes).toEqual([`guest:${ITEM}`]);
    unmount();
  });

  it('phiên ẩn danh bị thay bằng tài khoản (đăng nhập): xoá bản của phiên ẩn danh', async () => {
    await createQuizCache(store).save({
      identity: ANON,
      itemId: ITEM,
      itemSlug: 'trac-nghiem',
      spaceSlug: 'kinh-te-vi-mo',
      title: 'x',
      summary: null,
      isDraft: false,
      mode: 'practice',
      quiz: QUIZ,
      quizUpdatedAt: QUIZ.updated_at,
      spaceAccess: ACCESS,
    });
    renderHook(() => useOfflineSignOutPurge());
    emit('INITIAL_SESSION', ANON);
    emit('SIGNED_IN', ANON);
    await settle();
    expect(store.dump().quizzes).toHaveLength(1);
    emit('SIGNED_IN', ACCOUNT);
    await settle();
    expect(store.dump()).toEqual({ quizzes: [], access: [] });
  });

  async function saveFor(identity: string) {
    await createQuizCache(store).save({
      identity,
      itemId: ITEM,
      itemSlug: 'trac-nghiem',
      spaceSlug: 'kinh-te-vi-mo',
      title: 'x',
      summary: null,
      isDraft: false,
      mode: 'practice',
      quiz: QUIZ,
      quizUpdatedAt: QUIZ.updated_at,
      spaceAccess: ACCESS,
    });
  }

  it('phiên bị gỡ lúc khởi động (SIGNED_OUT trước INITIAL_SESSION): vẫn xoá bản của người trước', async () => {
    await saveFor(ACCOUNT);
    await saveFor('guest');
    renderHook(() => useOfflineSignOutPurge());
    emit('SIGNED_OUT', null);
    emit('INITIAL_SESSION', null);
    await settle();
    expect(store.dump().quizzes).toEqual([`guest:${ITEM}`]);
    expect(store.dump().access).toEqual(['guest:kinh-te-vi-mo']);
  });

  it('mất mạng: sự kiện không có phiên nhưng phiên còn lưu trên máy thì giữ bản lưu của người đó', async () => {
    await saveFor(ACCOUNT);
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: ACCOUNT } }));
    try {
      renderHook(() => useOfflineSignOutPurge());
      emit('INITIAL_SESSION', null);
      await settle();
      expect(store.dump().quizzes).toEqual([`${ACCOUNT}:${ITEM}`]);
    } finally {
      localStorage.removeItem('sb-test-auth-token');
    }
  });

  it('phiên bị thay bằng tài khoản khác (SIGNED_IN B, chưa thấy A): xoá bản của A', async () => {
    await saveFor(ACCOUNT);
    renderHook(() => useOfflineSignOutPurge());
    emit('SIGNED_IN', ANON);
    await settle();
    expect(store.dump()).toEqual({ quizzes: [], access: [] });
  });
});
