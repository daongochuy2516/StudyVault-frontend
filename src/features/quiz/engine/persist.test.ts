import { describe, expect, it } from 'vitest';
import {
  addWrong,
  applyResult,
  clearGuestData,
  clearSession,
  createMemoryStorage,
  DEFAULT_GUEST_PREFS,
  emptyProgress,
  estimateBytes,
  exportProgress,
  GUEST_OWNER,
  importProgress,
  loadProgress,
  loadSession,
  PROGRESS_KEY,
  pruneWrong,
  removeCorrect,
  resetWrong,
  resolvePrefs,
  restoreSession,
  saveProgress,
  saveSession,
  sessionKey,
  sessionOwnerOf,
  setPrefs,
  wrongIds,
  type GuestPrefs,
  type StorageLike,
} from './persist';
import { answer, buildSession, check, next, select, toggleFlag } from './session';
import { config, makeQuiz, q } from './testing';

const T0 = 1_700_000_000_000;

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

describe('lưu / đọc phiên', () => {
  const quiz = makeQuiz(5, 3);

  it('round-trip', () => {
    const store = createMemoryStorage();
    let s = buildSession(quiz, config({ shuffleQuestions: true, shuffleOptions: true }), 9, T0);
    s = answer(s, 's1-1', 'b');
    s = toggleFlag(s, 's1-2');
    expect(saveSession(store, s, T0 + 1000)).toBe(true);
    const saved = loadSession(store, 'item-1');
    expect(saved).toEqual({ version: 1, savedAt: T0 + 1000, owner: GUEST_OWNER, session: s });
    expect(loadSession(store, 'other')).toBeNull();
    clearSession(store, 'item-1');
    expect(loadSession(store, 'item-1')).toBeNull();
  });

  it('attemptId và bộ lọc thẻ / độ khó lưu / đọc lại được; phiên cũ không có vẫn đọc được', () => {
    const store = createMemoryStorage();
    const id = '6f1c3c1e-8a4b-4f8e-9d2a-0b1c2d3e4f50';
    const base = buildSession(quiz, config(), 1, T0);
    const s = {
      ...base,
      config: { ...base.config, tags: ['t'], difficulties: [2 as const] },
      attemptId: id,
    };
    saveSession(store, s, T0);
    expect(loadSession(store, 'item-1')?.session).toEqual(s);
    const restored = restoreSession({ version: 1, savedAt: T0, session: s }, quiz, T0);
    expect(restored?.attemptId).toBe(id);

    const legacy = buildSession(quiz, config(), 1, T0);
    saveSession(store, legacy, T0);
    expect(loadSession(store, 'item-1')?.session.attemptId).toBeUndefined();

    saveSession(store, { ...legacy, attemptId: 'not-a-uuid' }, T0);
    expect(loadSession(store, 'item-1')).toBeNull();
  });

  it('khoảng có đầu trống vẫn lưu / đọc lại được', () => {
    const store = createMemoryStorage();
    const s = buildSession(quiz, config({ range: { from: NaN, to: 2 } }), 1, T0);
    expect(saveSession(store, s, T0)).toBe(true);
    expect(loadSession(store, 'item-1')?.session).toEqual(s);
  });

  it('phiên ghi kèm chủ: người khác (tài khoản khác, khách) không đọc / không xoá được', () => {
    const store = createMemoryStorage();
    const s = buildSession(quiz, config(), 1, T0);
    saveSession(store, s, T0, 'user-1');
    expect(sessionOwnerOf(store.getItem(sessionKey('item-1')))).toBe('user-1');
    expect(loadSession(store, 'item-1', 'user-1')?.session).toEqual(s);
    expect(loadSession(store, 'item-1', 'user-2')).toBeNull();
    expect(loadSession(store, 'item-1')).toBeNull();
    clearSession(store, 'item-1', 'user-2');
    clearSession(store, 'item-1');
    expect(loadSession(store, 'item-1', 'user-1')).not.toBeNull();
    clearSession(store, 'item-1', 'user-1');
    expect(store.getItem(sessionKey('item-1'))).toBeNull();
  });

  it('bản lưu cũ không có owner là của khách', () => {
    const store = createMemoryStorage();
    const s = buildSession(quiz, config(), 1, T0);
    store.setItem(sessionKey('item-1'), JSON.stringify({ version: 1, savedAt: T0, session: s }));
    expect(sessionOwnerOf(store.getItem(sessionKey('item-1')))).toBe(GUEST_OWNER);
    expect(loadSession(store, 'item-1')?.session).toEqual(s);
    expect(loadSession(store, 'item-1', 'user-1')).toBeNull();
  });

  it('dữ liệu hỏng không ném lỗi', () => {
    const store = createMemoryStorage({
      [sessionKey('a')]: '{not json',
      [sessionKey('b')]: JSON.stringify({ version: 1, savedAt: 1, session: { version: 2 } }),
      [sessionKey('c')]: 'null',
    });
    expect(loadSession(store, 'a')).toBeNull();
    expect(loadSession(store, 'b')).toBeNull();
    expect(loadSession(store, 'c')).toBeNull();
  });

  it('storage ném lỗi (bị chặn / hết dung lượng) không làm hỏng app', () => {
    const broken: StorageLike = {
      get length(): number {
        throw new Error('blocked');
      },
      key: () => {
        throw new Error('blocked');
      },
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const s = buildSession(quiz, config(), 1, T0);
    expect(saveSession(broken, s)).toBe(false);
    expect(loadSession(broken, 'item-1')).toBeNull();
    expect(loadProgress(broken)).toEqual(emptyProgress());
    expect(estimateBytes(broken)).toBe(0);
    expect(clearGuestData(broken)).toBe(0);
    expect(() => clearSession(broken, 'item-1')).not.toThrow();
  });
});

describe('restoreSession', () => {
  it('không đổi gì: giữ nguyên phiên (thi có giờ giữ startedAt)', () => {
    const quiz = makeQuiz(5, 0);
    const s = buildSession(quiz, config({ mode: 'exam', timeLimitSec: 600 }), 3, T0);
    const r = restoreSession({ version: 1, savedAt: T0 + 5000, session: s }, quiz, T0 + 99_000);
    expect(r).toEqual(s);
  });

  it('không giới hạn giờ: không tính khoảng trang bị đóng', () => {
    const quiz = makeQuiz(5, 0);
    const s = buildSession(quiz, config(), 3, T0);
    const r = restoreSession({ version: 1, savedAt: T0 + 30_000, session: s }, quiz, T0 + 500_000);
    expect(r?.startedAt).toBe(T0 + 500_000 - 30_000);
  });

  it('quiz bị sửa: câu xoá thì bỏ, phương án xoá thì gỡ khỏi lựa chọn và thứ tự', () => {
    const multi = q({ id: 'm', section_id: 's1', number: 9, sort_order: 9, type: 'multiple' });
    const quiz = makeQuiz(4, 0, [multi]);
    let s = buildSession(quiz, config({ mode: 'exam', shuffleOptions: true }), 5, T0);
    s = answer(s, 's1-1', 'b');
    s = answer(s, 's1-2', 'c');
    s = answer(s, 'm', ['a', 'c']);
    s = toggleFlag(s, 's1-3');
    s = { ...s, current: 2 }; // đang đứng ở s1-3

    const edited = {
      ...quiz,
      questions: quiz.questions
        .filter((x) => x.id !== 's1-3')
        .map((x) => {
          if (x.id === 's1-2' || x.id === 'm') {
            return { ...x, options: x.options.filter((o) => o.id !== 'c') };
          }
          if (x.id === 's1-1') return { ...x, options: [...x.options, { id: 'e', md: 'mới' }] };
          return x;
        }),
    };
    const r = restoreSession({ version: 1, savedAt: T0, session: s }, edited, T0);
    if (!r) throw new Error('null');
    expect(r.questionOrder).toEqual(['s1-1', 's1-2', 's1-4', 'm']);
    expect(r.current).toBe(2); // sang câu còn lại kế tiếp (s1-4)
    expect(r.answers).toEqual({ 's1-1': 'b', m: ['a'] });
    expect(r.flagged).toEqual([]);
    expect(r.optionOrder['s1-2']).not.toContain('c');
    expect(r.optionOrder['s1-2']).toHaveLength(3);
    expect(r.optionOrder['s1-1']?.slice(0, 4)).toEqual(s.optionOrder['s1-1']);
    expect(r.optionOrder['s1-1']?.[4]).toBe('e');
  });

  it('luyện tập: câu đã chấm mà lựa chọn bị gỡ thì mở khoá; câu bỏ qua giữ khoá', () => {
    const quiz = makeQuiz(3, 0);
    let s = buildSession(quiz, config(), 1, T0);
    const q1 = quiz.questions[0];
    if (!q1) throw new Error('thiếu câu');
    s = select(s, q1, 'b'); // chấm s1-1
    s = next(s); // sang s1-2
    s = next(s); // bỏ qua s1-2
    const edited = {
      ...quiz,
      questions: quiz.questions.map((x) =>
        x.id === 's1-1' ? { ...x, options: x.options.filter((o) => o.id !== 'b') } : x,
      ),
    };
    const r = restoreSession({ version: 1, savedAt: T0, session: s }, edited, T0);
    expect(r?.answers['s1-1']).toBeUndefined();
    expect(r?.checked['s1-1']).toBeUndefined();
    expect(r?.checked['s1-2']).toBe(true);
    expect(r?.skipped).toEqual(['s1-2']);
  });

  it('đổi loại câu: lựa chọn sai kiểu bị bỏ', () => {
    const quiz = makeQuiz(2, 0);
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, T0);
    s = answer(s, 's1-1', 'a');
    const edited = {
      ...quiz,
      questions: quiz.questions.map((x) =>
        x.id === 's1-1' ? { ...x, type: 'short_text' as const, options: [], answer: ['a'] } : x,
      ),
    };
    const r = restoreSession({ version: 1, savedAt: T0, session: s }, edited, T0);
    // id phương án cũ không được coi là chữ đã gõ; thứ tự phương án thành rỗng
    expect(r?.optionOrder['s1-1']).toEqual([]);
    expect(r?.answers['s1-1']).toBeUndefined();
    const toMulti = {
      ...quiz,
      questions: quiz.questions.map((x) =>
        x.id === 's1-1' ? { ...x, type: 'multiple' as const, answer: ['a', 'b'] } : x,
      ),
    };
    expect(restoreSession({ version: 1, savedAt: T0, session: s }, toMulti, T0)?.answers).toEqual({
      's1-1': ['a'],
    });
  });

  it('short_text → single: chữ đã gõ trùng id phương án không thành lựa chọn', () => {
    const st = q({ id: 'st', type: 'short_text', options: [], answer: ['a'] });
    const quiz = makeQuiz(0, 0, [st]);
    const s = answer(buildSession(quiz, config({ mode: 'exam' }), 1, T0), 'st', 'a');
    const edited = { ...quiz, questions: [q({ id: 'st', type: 'single' })] };
    expect(restoreSession({ version: 1, savedAt: T0, session: s }, edited, T0)?.answers).toEqual(
      {},
    );
  });

  it('phiên không trộn phương án: sau khi sửa dùng thứ tự gốc mới', () => {
    const quiz = makeQuiz(1, 0);
    const s = buildSession(quiz, config({ mode: 'exam' }), 1, T0);
    const edited = {
      ...quiz,
      questions: quiz.questions.map((x) => ({
        ...x,
        options: [
          { id: 'a', md: '' },
          { id: 'e', md: 'chen giua' },
          { id: 'b', md: '' },
          { id: 'c', md: '' },
        ],
      })),
    };
    const r = restoreSession({ version: 1, savedAt: T0, session: s }, edited, T0);
    expect(r?.optionOrder['s1-1']).toEqual(['a', 'e', 'b', 'c']);
  });

  it('không sửa phiên đã lưu và quiz', () => {
    const quiz = deepFreeze(makeQuiz(3, 0));
    let s = buildSession(quiz, config({ shuffleOptions: true, shuffleQuestions: true }), 4, T0);
    s = select(s, quiz.questions[0] ?? q({ id: 'x' }), 'b');
    const saved = deepFreeze({ version: 1 as const, savedAt: T0, session: s });
    const edited = { ...quiz, questions: quiz.questions.slice(1) };
    expect(() => restoreSession(saved, edited, T0 + 10)).not.toThrow();
  });

  it('không còn câu nào / khác mục → null', () => {
    const quiz = makeQuiz(2, 0);
    const s = buildSession(quiz, config(), 1, T0);
    expect(restoreSession({ version: 1, savedAt: T0, session: s }, makeQuiz(0, 1), T0)).toBeNull();
    expect(
      restoreSession({ version: 1, savedAt: T0, session: s }, { ...quiz, item_id: 'x' }, T0),
    ).toBeNull();
  });

  it('luyện tập multiple chưa kiểm tra được giữ, không bị khoá', () => {
    const multi = q({ id: 'm', type: 'multiple', answer: ['a', 'b'] });
    const quiz = makeQuiz(0, 0, [multi]);
    let s = buildSession(quiz, config(), 1, T0);
    s = select(s, multi, 'a');
    const r = restoreSession({ version: 1, savedAt: T0, session: s }, quiz, T0);
    expect(r?.answers.m).toEqual(['a']);
    expect(r && check(r, 'm').checked.m).toBe(true);
  });
});

describe('tiến độ của khách', () => {
  const prefs: GuestPrefs = {
    mode: 'exam',
    count: 20,
    timeMin: 30,
    shuffleQuestions: false,
    shuffleOptions: true,
  };

  it('mặc định khi chưa có / hỏng', () => {
    expect(loadProgress(createMemoryStorage())).toEqual(emptyProgress());
    expect(loadProgress(createMemoryStorage({ [PROGRESS_KEY]: '][' }))).toEqual(emptyProgress());
    expect(
      loadProgress(createMemoryStorage({ [PROGRESS_KEY]: JSON.stringify({ version: 2 }) })),
    ).toEqual(emptyProgress());
    expect(resolvePrefs(emptyProgress())).toEqual(DEFAULT_GUEST_PREFS);
  });

  it('phần hỏng về mặc định, phần lành giữ lại', () => {
    const store = createMemoryStorage({
      [PROGRESS_KEY]: JSON.stringify({ version: 1, wrong: { i1: ['a', 'a', 'b'] }, prefs: 'x' }),
    });
    expect(loadProgress(store)).toEqual({ version: 1, wrong: { i1: ['a', 'b'] }, prefs: null });
  });

  it('câu sai hỏng từng mục: chỉ bỏ mục hỏng', () => {
    const store = createMemoryStorage({
      [PROGRESS_KEY]:
        '{"version":1,"wrong":{"i1":["a"],"i2":[1],"__proto__":["x"],"i3":"q"},"prefs":null}',
    });
    const p = loadProgress(store);
    expect(p.wrong).toEqual({ i1: ['a'] });
    expect(Object.getPrototypeOf(p.wrong)).toBe(Object.prototype);
    expect(wrongIds(p, 'constructor')).toEqual([]);
  });

  it('resolvePrefs trả bản sao; hết dung lượng khi lưu tiến độ trả false', () => {
    const got = resolvePrefs(emptyProgress());
    got.count = 1;
    expect(DEFAULT_GUEST_PREFS.count).toBe(40);
    const full = {
      ...createMemoryStorage(),
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(saveProgress(full, emptyProgress())).toBe(false);
  });

  it('thêm / bỏ / đặt lại câu sai, round-trip', () => {
    const store = createMemoryStorage();
    let p = emptyProgress();
    p = addWrong(p, 'i1', ['q1', 'q2', 'q1']);
    p = addWrong(p, 'i2', ['q9']);
    p = removeCorrect(p, 'i1', ['q1']);
    expect(p.wrong).toEqual({ i1: ['q2'], i2: ['q9'] });
    p = applyResult(p, 'i1', { correctIds: ['q2'], wrongIds: ['q3'] });
    expect(p.wrong.i1).toEqual(['q3']);
    p = pruneWrong(p, 'i1', ['q4']);
    expect(p.wrong.i1).toBeUndefined();
    p = setPrefs(p, prefs);
    expect(saveProgress(store, p)).toBe(true);
    expect(loadProgress(store)).toEqual(p);
    expect(resetWrong(p, 'i2').wrong).toEqual({});
    expect(resetWrong(addWrong(p, 'i3', ['x'])).wrong).toEqual({});
    expect(resolvePrefs(setPrefs(p, null))).toEqual(DEFAULT_GUEST_PREFS);
  });

  it('xuất / nhập: gộp câu sai, thay tuỳ chọn', () => {
    const source = setPrefs(addWrong(emptyProgress(), 'i1', ['q1', 'q2']), prefs);
    const json = exportProgress(source, new Date('2026-12-01T00:00:00Z'));
    expect(JSON.parse(json)).toMatchObject({ app: 'studyvault', version: 1 });
    const target = addWrong(emptyProgress(), 'i1', ['q2', 'q7']);
    const r = importProgress(target, json);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.added).toBe(1);
    expect(r.progress.wrong.i1).toEqual(['q2', 'q7', 'q1']);
    expect(r.progress.prefs).toEqual(prefs);
  });

  it('nhập file sai định dạng', () => {
    const p = emptyProgress();
    expect(importProgress(p, 'không phải json')).toEqual({ ok: false, error: 'invalid_json' });
    expect(importProgress(p, JSON.stringify({ app: 'triet-quiz', version: 1, wrong: [] }))).toEqual(
      { ok: false, error: 'invalid_format' },
    );
    const bad = { app: 'studyvault', kind: 'guest-progress', version: 1, wrong: { i1: [1, 2] } };
    expect(importProgress(p, JSON.stringify(bad))).toEqual({ ok: false, error: 'invalid_format' });
    const badPrefs = {
      app: 'studyvault',
      kind: 'guest-progress',
      version: 1,
      wrong: {},
      prefs: { mode: 'x' },
    };
    expect(importProgress(p, JSON.stringify(badPrefs)).ok).toBe(false);
  });

  it('dung lượng và xoá toàn bộ', () => {
    // Khoá khác của app (mục mở gần đây, nháp nhập) không thuộc dữ liệu làm bài: không đếm, không xoá
    const store = createMemoryStorage({
      other: 'xxxxxxxx',
      'sv.theme': 'dark',
      'sv:recent:v1': '["a"]',
      'sv:import:v1:x': '{}',
    });
    expect(estimateBytes(store)).toBe(0);
    saveProgress(store, addWrong(emptyProgress(), 'i1', ['q1']));
    saveSession(store, buildSession(makeQuiz(2, 0), config(), 1, T0));
    const used = estimateBytes(store);
    expect(used).toBeGreaterThan(0);
    expect(used % 2).toBe(0);
    // Phiên dở của tài khoản không phải dữ liệu của khách: không đếm, không xoá.
    const other = buildSession({ ...makeQuiz(2, 0), item_id: 'item-acc' }, config(), 1, T0);
    saveSession(store, other, T0, 'user-1');
    expect(clearGuestData(store)).toBe(2);
    expect(estimateBytes(store)).toBe(0);
    expect(loadSession(store, 'item-acc', 'user-1')).not.toBeNull();
    expect(store.getItem('other')).toBe('xxxxxxxx');
    expect(store.getItem('sv.theme')).toBe('dark');
    expect(store.getItem('sv:recent:v1')).toBe('["a"]');
    expect(store.getItem('sv:import:v1:x')).toBe('{}');
  });
});

describe('phiên thi cố định thời gian', () => {
  it('giữ cờ strict và autoSubmitted sau khi lưu / đọc lại', () => {
    const storage = createMemoryStorage();
    const quiz = makeQuiz();
    const s = {
      ...buildSession(quiz, config({ mode: 'exam', timeLimitSec: 600 }), 1),
      exam: {
        status: 'graded' as const,
        sessionId: 'sess-1',
        strict: true,
        grade: {
          sessionId: 'sess-1',
          submittedAt: '2026-01-01T00:00:00Z',
          correct: 0,
          wrong: 0,
          blank: 1,
          total: 1,
          scorePct: 0,
          durationS: 600,
          late: false,
          timeUnverified: false,
          autoSubmitted: true,
          reveal: false,
        },
      },
    };
    saveSession(storage, s);
    expect(loadSession(storage, quiz.item_id)?.session.exam).toEqual(s.exam);
  });
});
