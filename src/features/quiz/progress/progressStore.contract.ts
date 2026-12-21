// Bộ test hợp đồng của ProgressStore: chạy y hệt cho kho khách (local) và kho tài khoản
// (account, server giả) trong progressStore.test.tsx (P5-12).
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  buildSession,
  finish,
  newlyGraded,
  select,
  summarize,
  type Session,
} from '../engine';
import { config, makeQuiz } from '../engine/testing';
import type { QuizData } from '../types';
import type { ProgressStore } from './types';

/** Quiz dùng chung cho mọi bộ chạy: 4 câu single, đáp án 'a', id s1-1…s1-4. */
export const CONTRACT_QUIZ: QuizData = makeQuiz(4, 0);
export const CONTRACT_ITEM = CONTRACT_QUIZ.item_id;

export interface MountedStore {
  result: () => ProgressStore;
  unmount: () => void;
}

export interface ProgressStoreHarness {
  render(itemId: string): MountedStore;
  /** Cùng nơi lưu, một "thiết bị" khác (tài khoản: QueryClient khác). */
  renderSecond(itemId: string): MountedStore;
  /** Đợi mọi lần ghi đang bay xong (tài khoản); local ghi đồng bộ nên không cần. */
  settle?: () => Promise<void>;
}

let seq = 0;
function uuid(): string {
  seq++;
  return `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
}

function session(mode: 'practice' | 'exam'): Session {
  return { ...buildSession(CONTRACT_QUIZ, config({ mode }), 1), attemptId: uuid() };
}

function question(id: string) {
  const q = CONTRACT_QUIZ.questions.find((x) => x.id === id);
  if (!q) throw new Error(id);
  return q;
}

/** Luyện tập: bấm phương án cho từng câu (chấm ngay), ghi như trang quiz làm. */
function practice(store: () => ProgressStore, picks: Record<string, string>): Session {
  let s = session('practice');
  for (const [qid, opt] of Object.entries(picks)) {
    const before = s;
    s = select(s, question(qid), opt);
    const graded = newlyGraded(before, s, new Map(CONTRACT_QUIZ.questions.map((q) => [q.id, q])));
    const current = s;
    act(() => store().recordGraded(current, graded));
  }
  return s;
}

function sorted(ids: readonly string[]): string[] {
  return [...ids].sort();
}

async function ready(m: MountedStore) {
  await waitFor(() => expect(m.result().ready).toBe(true));
}

export function describeProgressStore(name: string, makeHarness: () => ProgressStoreHarness) {
  describe(`ProgressStore hợp đồng: ${name}`, () => {
    it('bắt đầu rỗng', async () => {
      const m = makeHarness().render(CONTRACT_ITEM);
      await ready(m);
      expect(m.result().wrongIds).toEqual([]);
      expect(m.result().flaggedIds).toEqual([]);
      expect(m.result().error).toBeNull();
      expect(m.result().kind === 'account').toBe(m.result().supportsFlags);
      m.unmount();
    });

    it('recordGraded: sai thì thêm, lượt sau làm đúng thì bỏ', async () => {
      const m = makeHarness().render(CONTRACT_ITEM);
      await ready(m);
      practice(m.result, { 's1-1': 'b', 's1-2': 'c', 's1-3': 'a' });
      await waitFor(() => expect(sorted(m.result().wrongIds)).toEqual(['s1-1', 's1-2']));
      practice(m.result, { 's1-1': 'a' });
      await waitFor(() => expect(m.result().wrongIds).toEqual(['s1-2']));
      m.unmount();
    });

    it('recordFinished: áp đúng / sai của cả lượt, câu bỏ trống giữ nguyên', async () => {
      const m = makeHarness().render(CONTRACT_ITEM);
      await ready(m);
      practice(m.result, { 's1-3': 'b', 's1-4': 'b' });
      await waitFor(() => expect(sorted(m.result().wrongIds)).toEqual(['s1-3', 's1-4']));

      let s = session('exam');
      s = answer(s, 's1-1', 'a'); // đúng
      s = answer(s, 's1-2', 'd'); // sai
      s = answer(s, 's1-4', 'a'); // đúng → bỏ khỏi tập sai
      // s1-3 bỏ trống → vẫn còn trong tập sai
      const done = finish(s);
      const summary = summarize(done, CONTRACT_QUIZ);
      act(() => m.result().recordFinished(done, summary));
      await waitFor(() => expect(sorted(m.result().wrongIds)).toEqual(['s1-2', 's1-3']));
      m.unmount();
    });

    it('resetWrong xoá danh sách câu sai của quiz', async () => {
      const m = makeHarness().render(CONTRACT_ITEM);
      await ready(m);
      practice(m.result, { 's1-1': 'b', 's1-2': 'b' });
      await waitFor(() => expect(m.result().wrongIds).toHaveLength(2));
      await act(() => m.result().resetWrong());
      await waitFor(() => expect(m.result().wrongIds).toEqual([]));
      m.unmount();
    });

    it('đánh dấu lâu dài chỉ khi supportsFlags', async () => {
      const m = makeHarness().render(CONTRACT_ITEM);
      await ready(m);
      const supports = m.result().supportsFlags;
      act(() => m.result().setFlag('s1-2', true));
      await waitFor(() => expect(m.result().flaggedIds).toEqual(supports ? ['s1-2'] : []));
      act(() => m.result().setFlag('s1-2', false));
      await waitFor(() => expect(m.result().flaggedIds).toEqual([]));
      m.unmount();
    });

    it('thiết bị khác thấy cùng tập câu sai (và đánh dấu)', async () => {
      const h = makeHarness();
      const a = h.render(CONTRACT_ITEM);
      await ready(a);
      practice(a.result, { 's1-4': 'c' });
      act(() => a.result().setFlag('s1-1', true));
      await waitFor(() => expect(a.result().wrongIds).toEqual(['s1-4']));
      await h.settle?.();
      const b = h.renderSecond(CONTRACT_ITEM);
      await ready(b);
      await waitFor(() => expect(b.result().wrongIds).toEqual(['s1-4']));
      expect(b.result().flaggedIds).toEqual(b.result().supportsFlags ? ['s1-1'] : []);
      a.unmount();
      b.unmount();
    });
  });
}
