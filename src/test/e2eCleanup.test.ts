import { describe, expect, it } from 'vitest';

// 022_lockdown thu quyền DELETE trên items / spaces của mọi client, kể cả admin. Spec e2e nào còn
// dọn bằng DELETE thẳng sẽ nhận 403: helper ném lỗi thì CI đỏ, helper nuốt lỗi thì dữ liệu test dồn
// lại trên stack dùng chung. Dọn phải đi tests/e2e/support/trash.ts (trash_* → purge_*).
const specs = import.meta.glob<string>('/tests/e2e/**/*.spec.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const DELETE_CALL = /method:\s*['"]DELETE['"]|request\.delete\(|\.delete\(\s*`/;
const LOCKED_TABLE = /\b(items|spaces)\?/;

/** Dòng gọi DELETE (kèm dòng trước) mà nhắm vào items / spaces. */
function directDeletes(source: string): string[] {
  const lines = source.split('\n');
  const hits: string[] = [];
  lines.forEach((line, i) => {
    if (!DELETE_CALL.test(line)) return;
    const window = `${lines[i - 1] ?? ''}\n${line}`;
    if (LOCKED_TABLE.test(window)) hits.push(`${i + 1}: ${line.trim()}`);
  });
  return hits;
}

describe('dọn dữ liệu e2e sau 022_lockdown', () => {
  it('nhận ra các kiểu DELETE thẳng cũ', () => {
    expect(
      directDeletes("await rest(`items?slug=eq.${s}&space_id=eq.${x}`, { method: 'DELETE' }, a);"),
    ).toHaveLength(1);
    expect(
      directDeletes("rest(`spaces?id=eq.${id}`, { method: 'DELETE' }, a).catch(() => null);"),
    ).toHaveLength(1);
    expect(
      directDeletes(
        "await fetch(`${API}/rest/v1/items?slug=in.(${slugs})`, {\n    method: 'DELETE',",
      ),
    ).toHaveLength(1);
    expect(
      directDeletes('await request.delete(`${API}/rest/v1/items?id=eq.${id}`, { headers });'),
    ).toHaveLength(1);
    expect(directDeletes('for (const p of list) objects.delete(p);')).toEqual([]);
    expect(
      directDeletes("await rest(`annotations?id=eq.${id}`, { method: 'DELETE' }, a);"),
    ).toEqual([]);
  });

  it('có spec để quét', () => {
    expect(Object.keys(specs).length).toBeGreaterThan(5);
  });

  it.each(Object.entries(specs))('%s không xoá thẳng items / spaces', (_path, source) => {
    expect(directDeletes(source)).toEqual([]);
  });
});
