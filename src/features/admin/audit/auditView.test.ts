import { describe, expect, it } from 'vitest';
import { ADMIN_ONLY_ENTITIES, AUDIT_ACTIONS, AUDIT_ENTITIES } from '../../../api/audit';
import { vi as dict } from '../../../i18n/vi';
import {
  actionLabelKey,
  actionTone,
  badRange,
  describeDiff,
  entityLabelKey,
  filterEntities,
  hasFilters,
  parseFilters,
  roleLabelKey,
  toDiffValue,
  VALUE_MAX,
  withFilter,
  withoutFilters,
} from './auditView';

const S = '11111111-2222-4333-8444-555555555555';
const U = 'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE';

describe('bộ lọc trên URL', () => {
  it('đọc giá trị hợp lệ, bỏ giá trị lạ', () => {
    const p = new URLSearchParams(
      `entity=items&action=trash&actor=${U}&space=${S}&from=2026-12-01&to=2026-12-21`,
    );
    expect(parseFilters(p)).toEqual({
      entity: 'items',
      action: 'trash',
      actor: U.toLowerCase(),
      space: S,
      from: '2026-12-01',
      to: '2026-12-21',
    });
    const bad = new URLSearchParams('entity=attempts&action=drop&actor=x&space=1&from=hôm-qua');
    expect(parseFilters(bad)).toEqual({
      entity: null,
      action: null,
      actor: null,
      space: null,
      from: null,
      to: null,
    });
  });

  it('tab của không gian: không gian cố định, không đọc ?space', () => {
    const p = new URLSearchParams(`space=${S}`);
    expect(parseFilters(p, 'fixed').space).toBe('fixed');
    expect(hasFilters(parseFilters(p, 'fixed'), 'fixed')).toBe(false);
    expect(hasFilters(parseFilters(p))).toBe(true);
  });

  it('đổi / bỏ bộ lọc giữ nguyên tham số khác (?tab)', () => {
    const p = new URLSearchParams('tab=audit&entity=items');
    expect(withFilter(p, 'action', 'trash').toString()).toBe('tab=audit&entity=items&action=trash');
    expect(withFilter(p, 'entity', null).toString()).toBe('tab=audit');
    expect(withFilter(p, 'entity', '').toString()).toBe('tab=audit');
    expect(
      withoutFilters(new URLSearchParams('tab=audit&entity=items&from=2026-12-01')).toString(),
    ).toBe('tab=audit');
    expect(p.toString()).toBe('tab=audit&entity=items');
  });

  it('khoảng ngày ngược', () => {
    const f = parseFilters(new URLSearchParams('from=2026-12-21&to=2026-12-01'));
    expect(badRange(f)).toBe(true);
    expect(badRange(parseFilters(new URLSearchParams('from=2026-12-01&to=2026-12-01')))).toBe(
      false,
    );
  });
});

describe('nhãn', () => {
  it('mọi hành động / thực thể có chuỗi trong từ điển', () => {
    for (const a of AUDIT_ACTIONS) {
      const key = actionLabelKey(a);
      expect(key && key in dict).toBe(true);
    }
    for (const e of AUDIT_ENTITIES) {
      const key = entityLabelKey(e);
      expect(key && key in dict).toBe(true);
    }
    expect(actionLabelKey('drop')).toBeNull();
    expect(entityLabelKey('attempts')).toBeNull();
    expect(roleLabelKey('editor')).toBe('audit.role.editor');
    expect(roleLabelKey('lạ')).toBe('audit.role.system');
  });

  it('màu theo hành động', () => {
    expect(actionTone('delete')).toBe('danger');
    expect(actionTone('trash')).toBe('danger');
    expect(actionTone('publish')).toBe('success');
    expect(actionTone('password_change')).toBe('warning');
    expect(actionTone('update')).toBe('accent');
    expect(actionTone('lạ')).toBe('neutral');
  });

  it('tab của không gian bỏ bảng chỉ admin thấy', () => {
    const scoped = filterEntities(AUDIT_ENTITIES, ADMIN_ONLY_ENTITIES, true);
    expect(scoped).not.toContain('profiles');
    expect(scoped).not.toContain('invite_codes');
    expect(scoped).toContain('questions');
    expect(filterEntities(AUDIT_ENTITIES, ADMIN_ONLY_ENTITIES, false)).toHaveLength(
      AUDIT_ENTITIES.length,
    );
  });
});

describe('toDiffValue', () => {
  it('chữ lớn {len, md5}, null, boolean, số, object', () => {
    expect(toDiffValue({ len: 12, md5: 'abc' })).toEqual({ type: 'text', len: 12, md5: 'abc' });
    expect(toDiffValue({ len: 12, md5: 'abc', x: 1 })).toEqual({
      type: 'plain',
      text: '{"len":12,"md5":"abc","x":1}',
    });
    expect(toDiffValue(null)).toEqual({ type: 'null' });
    expect(toDiffValue(undefined)).toEqual({ type: 'none' });
    expect(toDiffValue(true)).toEqual({ type: 'boolean', value: true });
    expect(toDiffValue(3)).toEqual({ type: 'plain', text: '3' });
    expect(toDiffValue(['a'])).toEqual({ type: 'plain', text: '["a"]' });
  });

  it('cắt giá trị quá dài', () => {
    const v = toDiffValue('x'.repeat(VALUE_MAX + 10));
    expect(v.type === 'plain' && Array.from(v.text).length).toBe(VALUE_MAX + 1);
  });
});

describe('describeDiff', () => {
  it('update: cột đổi, trước / sau', () => {
    expect(
      describeDiff({
        action: 'update',
        entity: 'items',
        diff: { old: { title: 'A', status: 'draft' }, new: { title: 'B', status: 'draft' } },
      }),
    ).toEqual({
      kind: 'fields',
      mode: 'update',
      fields: [
        {
          key: 'status',
          before: { type: 'plain', text: 'draft' },
          after: { type: 'plain', text: 'draft' },
        },
        { key: 'title', before: { type: 'plain', text: 'A' }, after: { type: 'plain', text: 'B' } },
      ],
    });
  });

  it('insert / delete', () => {
    const ins = describeDiff({ action: 'insert', entity: 'links', diff: { new: { url: 'u' } } });
    expect(ins).toMatchObject({ kind: 'fields', mode: 'insert' });
    const del = describeDiff({ action: 'delete', entity: 'items', diff: { old: { title: 'A' } } });
    expect(del).toMatchObject({ kind: 'fields', mode: 'delete', fields: [{ key: 'title' }] });
    expect(describeDiff({ action: 'insert', entity: 'x', diff: { new: {} } })).toEqual({
      kind: 'empty',
    });
  });

  it('tóm tắt hàng loạt', () => {
    expect(
      describeDiff({
        action: 'bulk_insert',
        entity: 'questions',
        diff: { n: 1000, sample_numbers: [1, 2, 3] },
      }),
    ).toEqual({
      kind: 'bulk',
      n: 1000,
      sample: ['1', '2', '3'],
      sampleOf: 'numbers',
      more: true,
      fields: [],
    });
    expect(
      describeDiff({
        action: 'bulk_update',
        entity: 'quiz_sections',
        diff: { n: 1, sample_keys: ['s1'], fields: ['title'] },
      }),
    ).toMatchObject({ sampleOf: 'keys', more: false, fields: ['title'] });
    expect(describeDiff({ action: 'bulk_delete', entity: 'questions', diff: {} })).toEqual({
      kind: 'empty',
    });
  });

  it('mật khẩu, hoàn tác, quá lớn', () => {
    expect(describeDiff({ action: 'password_change', entity: 'space_secrets', diff: {} })).toEqual({
      kind: 'password',
      cleared: false,
    });
    expect(
      describeDiff({ action: 'password_change', entity: 'space_secrets', diff: { cleared: true } }),
    ).toEqual({ kind: 'password', cleared: true });
    expect(
      describeDiff({
        action: 'undo',
        entity: 'import_runs',
        diff: {
          mode: 'append',
          run_at: '2026-12-21T08:00:00Z',
          stats: { inserted: 3, updated: 0, deleted: 1 },
        },
      }),
    ).toEqual({
      kind: 'undo',
      mode: 'append',
      runAt: '2026-12-21T08:00:00Z',
      stats: { inserted: 3, updated: 0, deleted: 1 },
    });
    expect(describeDiff({ action: 'undo', entity: 'import_runs', diff: {} })).toEqual({
      kind: 'undo',
      mode: null,
      runAt: null,
      stats: null,
    });
    expect(
      describeDiff({
        action: 'update',
        entity: 'quizzes',
        diff: { truncated: true, bytes: 20000, keys: ['settings'] },
      }),
    ).toEqual({ kind: 'truncated', bytes: 20000, keys: ['settings'] });
    expect(describeDiff({ action: 'update', entity: 'items', diff: {} })).toEqual({
      kind: 'empty',
    });
  });
});
