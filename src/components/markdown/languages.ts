/*
  Danh sách ngôn ngữ được tô màu (P2-40). Nằm riêng khỏi highlighter.ts để chunk Markdown chỉ
  mang bảng tên nhỏ này; Shiki và ngữ pháp từng ngôn ngữ chỉ tải khi gặp khối code cần tô.
  Tên chuẩn trùng id ngôn ngữ của Shiki.
*/
export const CODE_LANGUAGES = [
  'javascript',
  'typescript',
  'python',
  'c',
  'cpp',
  'java',
  'sql',
  'shellscript',
  'json',
  'html',
  'css',
  'markdown',
] as const;

export type CodeLanguage = (typeof CODE_LANGUAGES)[number];

const ALIASES: Record<string, CodeLanguage> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  py: 'python',
  python3: 'python',
  h: 'c',
  'c++': 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  bash: 'shellscript',
  sh: 'shellscript',
  shell: 'shellscript',
  zsh: 'shellscript',
  htm: 'html',
  md: 'markdown',
};

const KNOWN = new Set<string>(CODE_LANGUAGES);

function isCodeLanguage(value: string): value is CodeLanguage {
  return KNOWN.has(value);
}

/** Đổi tên trong fence (` ```TS `) sang tên chuẩn; ngôn ngữ ngoài danh sách trả undefined. */
export function resolveCodeLanguage(name: string): CodeLanguage | undefined {
  const value = name.trim().toLowerCase();
  if (isCodeLanguage(value)) return value;
  return Object.hasOwn(ALIASES, value) ? ALIASES[value] : undefined;
}
