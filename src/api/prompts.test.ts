import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeHandlers } from './testing';

const h = vi.hoisted(() => ({ handlers: {} as FakeHandlers, db: null as unknown }));

vi.mock('./client', () => ({ db: () => h.db }));

const { deletePromptOverride, listPromptOverrides, parseOverrides, savePromptOverride } =
  await import('./prompts');

let fake: ReturnType<typeof createFakeDb>;
beforeEach(() => {
  h.handlers = {};
  fake = createFakeDb({ from: (q) => h.handlers.from?.(q) ?? {} });
  h.db = fake.client;
});

const row = {
  template_id: 'quiz-extract',
  body: 'Trích {{SPEC_SVQF}}',
  based_on_version: 3,
  updated_at: '2026-12-01T00:00:00Z',
  updated_by: 'u1',
};

describe('prompt_overrides', () => {
  it('parseOverrides bỏ từng dòng hỏng, không phải mảng thì lỗi', () => {
    expect(parseOverrides([row, { ...row, template_id: 'Sai Id' }, { body: 1 }])).toEqual([
      {
        templateId: 'quiz-extract',
        body: 'Trích {{SPEC_SVQF}}',
        basedOnVersion: 3,
        updatedAt: '2026-12-01T00:00:00Z',
        updatedBy: 'u1',
      },
    ]);
    expect(() => parseOverrides({})).toThrow(/invalid_input/);
  });

  it('listPromptOverrides đọc bảng, sắp theo template_id', async () => {
    h.handlers.from = () => ({ data: [row] });
    const list = await listPromptOverrides();
    expect(list.map((o) => o.templateId)).toEqual(['quiz-extract']);
    expect(fake.queries[0]?.table).toBe('prompt_overrides');
    expect(fake.queries[0]?.ops.map((o) => o[0])).toEqual(['select', 'order']);
  });

  it('savePromptOverride upsert theo template_id, không gửi updated_by', async () => {
    h.handlers.from = () => ({ data: row });
    const saved = await savePromptOverride({
      templateId: 'quiz-extract',
      body: 'Trích {{SPEC_SVQF}}',
      basedOnVersion: 3,
    });
    expect(saved.basedOnVersion).toBe(3);
    const ops = fake.queries[0]!.ops;
    expect(ops[0]).toEqual([
      'upsert',
      { template_id: 'quiz-extract', body: 'Trích {{SPEC_SVQF}}', based_on_version: 3 },
      { onConflict: 'template_id' },
    ]);
  });

  it('lỗi quyền (RLS) thành ApiError; xoá lọc đúng mẫu', async () => {
    h.handlers.from = () => ({ error: { code: '42501', message: 'permission denied' } });
    await expect(
      savePromptOverride({ templateId: 'quiz-extract', body: 'x', basedOnVersion: 1 }),
    ).rejects.toMatchObject({ name: 'ApiError' });
    h.handlers.from = () => ({});
    await deletePromptOverride('quiz-solve');
    expect(fake.queries.at(-1)?.ops).toEqual([['delete'], ['eq', 'template_id', 'quiz-solve']]);
  });
});
