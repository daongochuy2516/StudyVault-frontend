import { describe, expect, it } from 'vitest';
import {
  GUEST_IDENTITY,
  OFFLINE_MAX_AGE_MS,
  OFFLINE_MAX_ENTRIES,
  createQuizCache,
  identityOf,
  offlineKey,
  type SaveQuizInput,
} from './quizCache';
import { memoryStore } from './store';

const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const ANON = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';
const DAY = 24 * 60 * 60 * 1000;

function setup(start = Date.UTC(2026, 11, 1)) {
  const store = memoryStore();
  const clock = { now: start };
  const cache = createQuizCache(store, () => clock.now);
  return { store, clock, cache };
}

function input(identity: string, n: number, over: Partial<SaveQuizInput> = {}): SaveQuizInput {
  const itemId = `item-${n}`;
  return {
    identity,
    itemId,
    itemSlug: `quiz-${n}`,
    spaceSlug: 'triet-hoc',
    title: `Quiz ${n}`,
    summary: null,
    isDraft: false,
    quiz: { item_id: itemId, questions: [] },
    mode: 'practice',
    quizUpdatedAt: '2026-12-01T00:00:00Z',
    spaceAccess: { reason: 'ok', space: { slug: 'triet-hoc' } },
    ...over,
  };
}

describe('khoá theo danh tính', () => {
  it('không có phiên → guest; có phiên (tài khoản hoặc ẩn danh) → uid', () => {
    expect(identityOf(null)).toBe(GUEST_IDENTITY);
    expect(identityOf(undefined)).toBe('guest');
    expect(identityOf('')).toBe('guest');
    expect(identityOf(ANON)).toBe(ANON);
    expect(offlineKey(ACCOUNT, 'item-1')).toBe(`${ACCOUNT}:item-1`);
  });

  it('ghi xong đọc lại được quiz, space_access và slug mục → item', async () => {
    const { cache, store } = setup();
    await cache.save(input(ACCOUNT, 1, { spaceSlug: ' Triet-Hoc ' }));
    expect(store.dump()).toEqual({
      quizzes: [`${ACCOUNT}:item-1`],
      access: [`${ACCOUNT}:triet-hoc`],
    });
    const rec = await cache.readQuiz(ACCOUNT, 'item-1');
    expect(rec).toMatchObject({ itemId: 'item-1', itemSlug: 'quiz-1', spaceSlug: 'triet-hoc' });
    expect(rec?.quiz).toEqual({ item_id: 'item-1', questions: [] });
    const access = await cache.readAccess(ACCOUNT, 'TRIET-HOC');
    expect(access?.access).toEqual({ reason: 'ok', space: { slug: 'triet-hoc' } });
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'quiz-1')).toMatchObject({
      itemId: 'item-1',
      title: 'Quiz 1',
    });
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'khong-co')).toBeNull();
  });

  it('khách, phiên ẩn danh và tài khoản không thấy bản của nhau', async () => {
    const { cache } = setup();
    await cache.save(input(GUEST_IDENTITY, 1));
    await cache.save(input(ANON, 2, { spaceSlug: 'kinh-te-vi-mo' }));
    await cache.save(input(ACCOUNT, 3));

    expect(await cache.readQuiz(GUEST_IDENTITY, 'item-2')).toBeNull();
    expect(await cache.readQuiz(ACCOUNT, 'item-2')).toBeNull();
    expect(await cache.readAccess(GUEST_IDENTITY, 'kinh-te-vi-mo')).toBeNull();
    expect(await cache.readAccess(ACCOUNT, 'kinh-te-vi-mo')).toBeNull();
    expect(await cache.findItem(OTHER, 'kinh-te-vi-mo', 'quiz-2')).toBeNull();
    expect(await cache.readQuiz(ANON, 'item-1')).toBeNull();
    expect(await cache.readQuiz(ANON, 'item-3')).toBeNull();

    expect(await cache.readQuiz(ANON, 'item-2')).not.toBeNull();
    expect(await cache.readQuiz(GUEST_IDENTITY, 'item-1')).not.toBeNull();
    expect(await cache.readQuiz(ACCOUNT, 'item-3')).not.toBeNull();
  });

  it('clearOthers: xoá bản của mọi danh tính khác, giữ của mình và của khách', async () => {
    const { cache, store } = setup();
    await cache.save(input(ANON, 1));
    await cache.save(input(ACCOUNT, 2, { spaceSlug: 'kinh-te-vi-mo' }));
    await cache.save(input(GUEST_IDENTITY, 3));
    await cache.clearOthers(ACCOUNT);
    expect(store.dump()).toEqual({
      quizzes: [`${ACCOUNT}:item-2`, `${GUEST_IDENTITY}:item-3`],
      access: [`${ACCOUNT}:kinh-te-vi-mo`, `${GUEST_IDENTITY}:triet-hoc`],
    });
  });

  it('đăng xuất xoá hết bản của đúng danh tính đó', async () => {
    const { cache, store } = setup();
    await cache.save(input(ANON, 1));
    await cache.save(input(ANON, 2, { spaceSlug: 'kinh-te-vi-mo' }));
    await cache.save(input(ACCOUNT, 3));
    await cache.clearIdentity(ANON);
    expect(store.dump()).toEqual({
      quizzes: [`${ACCOUNT}:item-3`],
      access: [`${ACCOUNT}:triet-hoc`],
    });
  });
});

describe('LRU 20 bản / 30 ngày', () => {
  it(`giữ ${OFFLINE_MAX_ENTRIES} quiz dùng gần nhất của mỗi danh tính`, async () => {
    const { cache, clock, store } = setup();
    for (let n = 1; n <= OFFLINE_MAX_ENTRIES; n++) {
      clock.now += 1000;
      await cache.save(input(ACCOUNT, n, { spaceSlug: `space-${n % 3}` }));
    }
    // Danh tính khác không tính vào hạn mức của ACCOUNT.
    await cache.save(input(GUEST_IDENTITY, 99));
    // Dùng lại quiz 1 (cũ nhất) → quiz 2 thành cũ nhất.
    clock.now += 1000;
    expect(await cache.readQuiz(ACCOUNT, 'item-1')).not.toBeNull();
    clock.now += 1000;
    await cache.save(input(ACCOUNT, 21, { spaceSlug: 'space-0' }));

    expect(await cache.readQuiz(ACCOUNT, 'item-2')).toBeNull();
    expect(await cache.findItem(ACCOUNT, 'space-2', 'quiz-2')).toBeNull();
    expect(await cache.readQuiz(ACCOUNT, 'item-1')).not.toBeNull();
    expect(await cache.readQuiz(ACCOUNT, 'item-21')).not.toBeNull();
    expect(store.dump().quizzes.filter((k) => k.startsWith(ACCOUNT))).toHaveLength(
      OFFLINE_MAX_ENTRIES,
    );
    expect(await cache.readQuiz(GUEST_IDENTITY, 'item-99')).not.toBeNull();
  });

  it('bản quá 30 ngày không đọc được và bị xoá', async () => {
    const { cache, clock, store } = setup();
    await cache.save(input(ACCOUNT, 1));
    clock.now += OFFLINE_MAX_AGE_MS - DAY;
    expect(await cache.readQuiz(ACCOUNT, 'item-1')).not.toBeNull();
    // Dùng lại không gia hạn: tuổi tính từ lần lưu (lần get_quiz thành công cuối).
    clock.now += 2 * DAY;
    expect(await cache.readAccess(ACCOUNT, 'triet-hoc')).toBeNull();
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'quiz-1')).toBeNull();
    expect(await cache.readQuiz(ACCOUNT, 'item-1')).toBeNull();
    expect(store.dump()).toEqual({ quizzes: [], access: [] });
  });

  it('lưu lại (mở online lần nữa) làm mới tuổi bản lưu', async () => {
    const { cache, clock } = setup();
    await cache.save(input(ACCOUNT, 1));
    clock.now += 20 * DAY;
    await cache.save(input(ACCOUNT, 1));
    clock.now += 20 * DAY;
    expect(await cache.readQuiz(ACCOUNT, 'item-1')).not.toBeNull();
  });
});

describe('xoá khi mất quyền', () => {
  it('need_password / not_found của không gian xoá mọi quiz của không gian đó, chỉ của danh tính đó', async () => {
    const { cache, store } = setup();
    await cache.save(input(ANON, 1, { spaceSlug: 'kinh-te-vi-mo' }));
    await cache.save(input(ANON, 2, { spaceSlug: 'kinh-te-vi-mo' }));
    await cache.save(input(ANON, 3, { spaceSlug: 'triet-hoc' }));
    await cache.save(input(ACCOUNT, 1, { spaceSlug: 'kinh-te-vi-mo' }));
    await cache.purgeSpace(ANON, 'Kinh-Te-Vi-Mo');
    expect(await cache.readAccess(ANON, 'kinh-te-vi-mo')).toBeNull();
    expect(await cache.readQuiz(ANON, 'item-1')).toBeNull();
    expect(await cache.readQuiz(ANON, 'item-2')).toBeNull();
    expect(await cache.readQuiz(ANON, 'item-3')).not.toBeNull();
    expect(await cache.readQuiz(ACCOUNT, 'item-1')).not.toBeNull();
    expect(store.dump().access).toEqual([`${ACCOUNT}:kinh-te-vi-mo`, `${ANON}:triet-hoc`]);
  });

  it('get_quiz not_found xoá đúng quiz đó và dòng slug của nó', async () => {
    const { cache, store } = setup();
    await cache.save(input(ACCOUNT, 1));
    await cache.save(input(ACCOUNT, 2));
    await cache.purgeQuiz(ACCOUNT, 'item-1');
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'quiz-1')).toBeNull();
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'quiz-2')).not.toBeNull();
    await cache.purgeQuiz(ACCOUNT, 'item-2');
    expect(store.dump()).toEqual({ quizzes: [], access: [] });
  });

  it('mục đổi slug: slug cũ không còn mở được bản lưu', async () => {
    const { cache } = setup();
    await cache.save(input(ACCOUNT, 1));
    await cache.save(input(ACCOUNT, 1, { itemSlug: 'ten-moi' }));
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'quiz-1')).toBeNull();
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'ten-moi')).toMatchObject({
      itemId: 'item-1',
    });
  });

  it('bản hỏng (sửa tay trong DevTools, phiên bản cũ) coi như không có', async () => {
    const { cache, store } = setup();
    await cache.save(input(ACCOUNT, 1));
    await store.put('quizzes', `${ACCOUNT}:item-1`, { quiz: 1 });
    await store.put('access', `${ACCOUNT}:hong`, 'rác');
    expect(await cache.readQuiz(ACCOUNT, 'item-1')).toBeNull();
    expect(await cache.readAccess(ACCOUNT, 'hong')).toBeNull();
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'quiz-1')).toBeNull();
  });
});

describe('định dạng 2 (batch E, D-51)', () => {
  it('lưu kèm chế độ, đọc ra đúng chế độ đã lưu', async () => {
    const { cache } = setup();
    await cache.save(input(ACCOUNT, 1, { mode: 'setup' }));
    const rec = await cache.readQuiz(ACCOUNT, 'item-1');
    expect(rec?.format).toBe(2);
    expect(rec?.mode).toBe('setup');
  });

  it('quiz chỉ thi (setup): không liệt kê ở trang offline, vẫn tìm được theo slug', async () => {
    const { cache } = setup();
    await cache.save(input(ACCOUNT, 1, { mode: 'setup' }));
    expect(await cache.listSpaces(ACCOUNT)).toEqual([]);
    await cache.save(input(ACCOUNT, 2));
    const [space] = await cache.listSpaces(ACCOUNT);
    expect(space?.items.map((m) => m.itemId)).toEqual(['item-2']);
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'quiz-1')).toMatchObject({
      itemId: 'item-1',
    });
  });

  it('bản ghi cũ (get_quiz, không có format 2) bị xoá khi đọc, kể cả dòng trong bảng access', async () => {
    const { cache, store } = setup();
    await cache.save(input(ACCOUNT, 1));
    const v2 = await store.get('quizzes', `${ACCOUNT}:item-1`);
    const { format: _f, mode: _m, ...v1 } = v2 as Record<string, unknown>;
    await store.put('quizzes', `${ACCOUNT}:item-1`, v1);
    expect(await cache.readQuiz(ACCOUNT, 'item-1')).toBeNull();
    expect(store.dump().quizzes).toEqual([]);
    expect(await cache.findItem(ACCOUNT, 'triet-hoc', 'quiz-1')).toBeNull();
  });
});

describe('slug lạ từ URL (review W11)', () => {
  it('"constructor", "toString", "__proto__" không phải mục đã lưu', async () => {
    const { cache } = setup();
    await cache.save(input(ACCOUNT, 1));
    for (const slug of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf']) {
      expect(await cache.findItem(ACCOUNT, 'triet-hoc', slug)).toBeNull();
    }
  });
});

describe('listSpaces (danh sách quiz đã lưu khi mất mạng)', () => {
  it('chỉ của danh tính đó, không gian dùng gần nhất trước, quiz mới nhất trước, bỏ bản hết hạn', async () => {
    const { cache, clock } = setup();
    await cache.save(input(ACCOUNT, 1));
    clock.now += 1000;
    await cache.save(input(ACCOUNT, 2, { spaceSlug: 'kinh-te' }));
    clock.now += 1000;
    await cache.save(input(ACCOUNT, 3));
    await cache.save(input(ANON, 4, { spaceSlug: 'rieng' }));

    const spaces = await cache.listSpaces(ACCOUNT);
    expect(spaces.map((s) => s.spaceSlug)).toEqual(['triet-hoc', 'kinh-te']);
    expect(spaces[0]!.items.map((i) => i.itemId)).toEqual(['item-3', 'item-1']);
    expect((await cache.listSpaces(ANON)).map((s) => s.spaceSlug)).toEqual(['rieng']);
    expect(await cache.listSpaces(GUEST_IDENTITY)).toEqual([]);

    clock.now += OFFLINE_MAX_AGE_MS - 1500;
    // item-1 (lưu sớm nhất) đã quá 30 ngày; item-2, item-3 còn.
    expect((await cache.listSpaces(ACCOUNT)).flatMap((s) => s.items.map((i) => i.itemId))).toEqual([
      'item-3',
      'item-2',
    ]);
  });
});
