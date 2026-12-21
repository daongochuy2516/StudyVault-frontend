// Đối chiếu từ điển en với vi (W15, D-49). Mọi part của vi phải có file en/<part>.ts và đã đăng ký
// trong en/parts.ts; không bỏ qua part nào.
import { describe, expect, it } from 'vitest';
import { enParts } from './en';
import { viParts } from './vi';

type EnModule = Record<string, unknown> & { identical?: readonly string[] };

const NOT_PARTS = new Set(['index', 'parts', 'types']);
const modules = import.meta.glob<EnModule>('./en/*.ts', { eager: true });

const enFiles = new Map<string, EnModule>();
for (const [path, mod] of Object.entries(modules)) {
  const name = path.replace(/^\.\/en\//, '').replace(/\.ts$/, '');
  if (NOT_PARTS.has(name) || name.endsWith('.test')) continue;
  enFiles.set(name, mod);
}

const viDicts = viParts as unknown as Record<string, Record<string, string>>;
const viNames = Object.keys(viDicts);
const registered = new Set(Object.keys(enParts));

// Được phép trùng tiếng Việt mà không cần khai trong `identical`: tên riêng / thương hiệu…
const SAME_VALUES = new Set([
  'StudyVault',
  'Claude',
  'ChatGPT',
  'Gemini',
  'Markdown',
  'KaTeX',
  'LaTeX',
  'Mermaid',
  'Supabase',
  'Netlify',
  'Cloudflare',
  'Email',
  'OK',
]);

// Tham số `{x}` hoặc dạng số nhiều `{x|một|nhiều}` (t.ts); so sánh theo tên tham số.
const PARAM = /\{(\w+)(?:\|[^{}]*)?\}/g;

/** …và chuỗi không có chữ thường: mã (SVQF, PDF, URL), số, dấu, tham số {x}. */
function isCodeLike(value: string): boolean {
  return /^[A-Z0-9\s.,:;/×%+\-–—#…·()[\]|<>=*_]*$/.test(value.replace(PARAM, ''));
}

function placeholders(value: string): string[] {
  return [...new Set([...value.matchAll(PARAM)].map((m) => `{${m[1]}}`))].sort();
}

/** Dạng số nhiều viết sai: phải đúng `{tên|dạng một|dạng nhiều}` (hai dạng, không lồng ngoặc). */
function badPlurals(value: string): string[] {
  return [...value.matchAll(/\{\w+\|[^{}]*\}/g)]
    .map((m) => m[0])
    .filter((p) => !/^\{\w+\|[^{}|]*\|[^{}|]*\}$/.test(p));
}

describe('file en/*.ts', () => {
  it('tên file trùng một part của vi và export const cùng tên', () => {
    expect([...enFiles.keys()].filter((name) => !viNames.includes(name))).toEqual([]);
    expect(
      [...enFiles].filter(([name, mod]) => typeof mod[name] !== 'object').map(([n]) => n),
    ).toEqual([]);
  });

  it('part đã đăng ký trong en/parts.ts đều có file', () => {
    expect([...registered].filter((name) => !enFiles.has(name))).toEqual([]);
  });

  it('mọi part của vi đều có file en và đã đăng ký', () => {
    expect(viNames.filter((name) => !enFiles.has(name))).toEqual([]);
    expect(viNames.filter((name) => !registered.has(name))).toEqual([]);
  });
});

describe.each(viNames)('en/%s.ts', (name) => {
  const mod: EnModule = enFiles.get(name) ?? {};
  const vi = viDicts[name] as Record<string, string>;
  const en = (mod[name] ?? {}) as Record<string, string>;
  const identical = new Set(mod.identical ?? []);

  it('cùng bộ khoá với vi', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
  });

  it('không có chuỗi rỗng', () => {
    const empty = Object.entries(en).filter(([, v]) => typeof v !== 'string' || v.trim() === '');
    expect(empty.map(([k]) => k)).toEqual([]);
  });

  it('giữ đúng các tham số {x} như vi', () => {
    const wrong = Object.keys(vi).filter(
      (key) => placeholders(vi[key] ?? '').join() !== placeholders(en[key] ?? '').join(),
    );
    expect(wrong).toEqual([]);
  });

  it('dạng số nhiều đúng cú pháp {x|một|nhiều}', () => {
    const wrong = Object.entries(en).filter(([, v]) => badPlurals(v).length > 0);
    expect(wrong.map(([k]) => k)).toEqual([]);
  });

  it('chuỗi trùng tiếng Việt chỉ khi nằm trong danh sách cho phép', () => {
    const same = Object.keys(vi).filter(
      (key) =>
        en[key] === vi[key] &&
        !identical.has(key) &&
        !SAME_VALUES.has(vi[key] ?? '') &&
        !isCodeLike(vi[key] ?? ''),
    );
    expect(same).toEqual([]);
  });

  it('`identical` chỉ ghi khoá có thật và thật sự trùng', () => {
    const stale = [...identical].filter((key) => !(key in vi) || en[key] !== vi[key]);
    expect(stale).toEqual([]);
  });
});
