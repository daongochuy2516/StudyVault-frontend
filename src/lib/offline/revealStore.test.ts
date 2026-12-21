import { describe, expect, it } from 'vitest';
import { OFFLINE_MAX_AGE_MS } from './quizCache';
import {
  createRevealStore,
  GUEST_REVEAL_MAX_AGE_MS,
  REVEAL_MAX_ENTRIES,
  type RevealInput,
} from './revealStore';
import { memoryStore } from './store';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

function input(sessionId: string, quizId = 'quiz-1'): RevealInput {
  return {
    quizId,
    sessionId,
    reveal: true,
    key: [{ q: 'q1', answer: 'a', explanation_md: 'Vì vậy.' }],
    assets: [{ name: 'h.png', storage_path: 'quiz/h.png' }],
  };
}

function setup() {
  const store = memoryStore();
  let clock = 1000;
  const reveals = createRevealStore(store, () => clock++);
  return { store, reveals };
}

describe('revealStore', () => {
  it('ghi / đọc theo danh tính; danh tính khác không đọc được', async () => {
    const { reveals } = setup();
    await reveals.put(A, input('s1'));
    expect(await reveals.get(A, 'quiz-1', 's1')).toMatchObject({
      sessionId: 's1',
      key: [{ q: 'q1', answer: 'a' }],
    });
    expect(await reveals.get(B, 'quiz-1', 's1')).toBeNull();
    expect(await reveals.listQuiz(B, 'quiz-1')).toEqual([]);
  });

  it('listQuiz chỉ trả phiên của đúng quiz, mới dùng trước', async () => {
    const { reveals } = setup();
    await reveals.put(A, input('s1'));
    await reveals.put(A, input('s2'));
    await reveals.put(A, input('s3', 'quiz-10'));
    await reveals.get(A, 'quiz-1', 's1'); // s1 vừa dùng
    expect((await reveals.listQuiz(A, 'quiz-1')).map((r) => r.sessionId)).toEqual(['s1', 's2']);
  });

  it(`giữ tối đa ${REVEAL_MAX_ENTRIES} phiên mỗi danh tính, bỏ phiên lâu không dùng nhất (LRU)`, async () => {
    const { store, reveals } = setup();
    for (let i = 0; i < REVEAL_MAX_ENTRIES; i++) await reveals.put(A, input(`s${i}`));
    await reveals.put(B, input('other'));
    await reveals.get(A, 'quiz-1', 's0'); // s0 vừa dùng: không bị bỏ
    await reveals.put(A, input('new'));
    const keys = store.dump().reveals ?? [];
    expect(keys.filter((k) => k.startsWith(`${A}:`))).toHaveLength(REVEAL_MAX_ENTRIES);
    expect(await reveals.get(A, 'quiz-1', 's1')).toBeNull();
    expect(await reveals.get(A, 'quiz-1', 's0')).not.toBeNull();
    expect(await reveals.get(A, 'quiz-1', 'new')).not.toBeNull();
    // Danh tính khác không bị tính chung.
    expect(await reveals.get(B, 'quiz-1', 'other')).not.toBeNull();
  });

  it('đăng xuất: clearIdentity xoá bản của phiên; clearOthers giữ bản của khách', async () => {
    const { store, reveals } = setup();
    await reveals.put(A, input('s1'));
    await reveals.put(B, input('s2'));
    await reveals.put('guest', input('s3'));
    await reveals.clearIdentity(A);
    expect(store.dump().reveals).toEqual([`${B}:quiz-1:s2`, 'guest:quiz-1:s3']);
    await reveals.clearOthers(A);
    expect(store.dump().reveals).toEqual(['guest:quiz-1:s3']);
  });

  it('bản không dùng quá 30 ngày bị bỏ (máy dùng chung: đáp án / bí mật khách không nằm mãi)', async () => {
    const store = memoryStore();
    let clock = 1000;
    const reveals = createRevealStore(store, () => clock);
    await reveals.put('guest', input('old'));
    clock += OFFLINE_MAX_AGE_MS / 2;
    await reveals.put('guest', input('recent'));
    clock += OFFLINE_MAX_AGE_MS / 2 + 1;
    expect(await reveals.get('guest', 'quiz-1', 'old')).toBeNull();
    expect((await reveals.listQuiz('guest', 'quiz-1')).map((r) => r.sessionId)).toEqual(['recent']);
    expect(store.dump().reveals).toEqual(['guest:quiz-1:recent']);
  });

  it('bản hỏng (không qua zod) bị bỏ khi đọc', async () => {
    const { store, reveals } = setup();
    await store.put('reveals', `${A}:quiz-1:bad`, { quizId: 'quiz-1', key: 'x' });
    await reveals.put(A, input('s1'));
    expect((await reveals.listQuiz(A, 'quiz-1')).map((r) => r.sessionId)).toEqual(['s1']);
    expect(store.dump().reveals).toEqual([`${A}:quiz-1:s1`]);
  });

  it('phiên khách (có bí mật): bỏ 12 giờ sau lần ghi đầu dù vẫn dùng; phiên tài khoản giữ', async () => {
    const store = memoryStore();
    let clock = 1000;
    const reveals = createRevealStore(store, () => clock);
    const secret = 'a'.repeat(64);
    await reveals.put('guest', { ...input('g1'), secret });
    await reveals.put(A, input('acc'));
    clock += GUEST_REVEAL_MAX_AGE_MS / 2;
    // Dùng lại và ghi lại (hỏi lại server) không gia hạn: tuổi tính từ lần ghi đầu.
    expect(await reveals.get('guest', 'quiz-1', 'g1')).not.toBeNull();
    await reveals.put('guest', { ...input('g1'), secret });
    clock += GUEST_REVEAL_MAX_AGE_MS / 2 - 1;
    expect(await reveals.get('guest', 'quiz-1', 'g1')).not.toBeNull();
    clock += 2;
    expect(await reveals.listQuiz('guest', 'quiz-1')).toEqual([]);
    expect(await reveals.get('guest', 'quiz-1', 'g1')).toBeNull();
    expect(await reveals.get(A, 'quiz-1', 'acc')).not.toBeNull();
    expect(store.dump().reveals).toEqual([`${A}:quiz-1:acc`]);
  });

  it('phiên khách: tuổi tính từ lúc nộp (gradedAt), ghi lại sau khi đã bỏ không làm sống lại', async () => {
    const store = memoryStore();
    let clock = 1_000_000;
    const reveals = createRevealStore(store, () => clock);
    const secret = 'a'.repeat(64);
    const gradedAt = clock;
    await reveals.put('guest', { ...input('g1'), secret, gradedAt });
    clock += GUEST_REVEAL_MAX_AGE_MS + 30 * 60 * 1000;
    expect(await reveals.get('guest', 'quiz-1', 'g1')).toBeNull();
    // Server chưa kịp dọn (lượt dọn hằng giờ) nên màn xem lại vẫn lấy được kết quả và ghi lại.
    await reveals.put('guest', { ...input('g1'), secret, gradedAt });
    expect(store.dump().reveals ?? []).toEqual([]);
    expect(await reveals.get('guest', 'quiz-1', 'g1')).toBeNull();
    // Lần ghi đầu muộn (mở lại trang) vẫn tính từ lúc nộp; giờ server sau giờ máy thì lấy giờ máy.
    clock = 5_000_000;
    await reveals.put('guest', { ...input('g2'), secret, gradedAt: clock - 1000 });
    await reveals.put('guest', { ...input('g3'), secret, gradedAt: clock + 60_000 });
    clock += GUEST_REVEAL_MAX_AGE_MS - 500;
    expect(await reveals.get('guest', 'quiz-1', 'g2')).toBeNull();
    expect(await reveals.get('guest', 'quiz-1', 'g3')).not.toBeNull();
  });

  it('remove bỏ bản của đúng một phiên', async () => {
    const { store, reveals } = setup();
    await reveals.put('guest', input('s1'));
    await reveals.put('guest', input('s2'));
    await reveals.remove('guest', 'quiz-1', 's1');
    expect(store.dump().reveals).toEqual(['guest:quiz-1:s2']);
  });
});
