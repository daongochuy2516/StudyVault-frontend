// Dịch lỗi / cảnh báo SVLF (src/formats/svlf.ts chỉ trả mã + đường dẫn + dòng) sang chữ hiển thị.
import type { SvlfIssue } from '../../../formats/svlf';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';

const FIELD_KEYS: Record<string, TranslationKey> = {
  format: 'lessonAdmin.field.format',
  version: 'lessonAdmin.field.version',
  title: 'lessonAdmin.field.title',
  summary: 'lessonAdmin.field.summary',
  tags: 'lessonAdmin.field.tags',
  layout: 'lessonAdmin.field.layout',
};

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

/** Tên trường front matter của lỗi ("Thẻ 3"), '' nếu lỗi ở thân bài / cả tài liệu. */
function fieldText(path: string): string {
  const m = /^frontMatter\.([a-z]+)(?:\[(\d+)\])?/.exec(path);
  if (!m) return '';
  const key = FIELD_KEYS[m[1] ?? ''];
  if (!key) return m[1] ?? '';
  return m[2] !== undefined ? `${t(key)} ${Number(m[2]) + 1}` : t(key);
}

/** "Dòng 12 · Thẻ 3"; '' khi không biết vị trí. */
export function svlfIssueLocation(issue: Pick<SvlfIssue, 'path' | 'line'>): string {
  const parts: string[] = [];
  if (issue.line !== null) parts.push(t('lessonAdmin.loc.line', { n: issue.line }));
  const field = fieldText(issue.path);
  if (field) parts.push(field);
  return parts.join(' · ');
}

/** Thông điệp của một lỗi / cảnh báo SVLF. */
export function svlfIssueMessage(issue: Pick<SvlfIssue, 'code' | 'path' | 'params'>): string {
  const p = issue.params ?? {};
  switch (issue.code) {
    case 'E_FRONT_MATTER':
      return t('lessonAdmin.issue.E_FRONT_MATTER');
    case 'E_YAML':
      return t('lessonAdmin.issue.E_YAML');
    case 'E_FORMAT':
      return t('lessonAdmin.issue.E_FORMAT');
    case 'E_REQUIRED':
      return t('lessonAdmin.issue.E_REQUIRED', { field: fieldText(issue.path) || issue.path });
    case 'E_INVALID':
      return t('lessonAdmin.issue.E_INVALID', { field: fieldText(issue.path) || issue.path });
    case 'E_LIMIT':
      return issue.path === 'body'
        ? t('lessonAdmin.issue.E_LIMIT_BODY', { max: str(p.max) })
        : t('lessonAdmin.issue.E_LIMIT', { field: fieldText(issue.path), max: str(p.max) });
    case 'W_UNKNOWN_KEY':
      return t('lessonAdmin.issue.W_UNKNOWN_KEY', { key: str(p.key) });
    case 'W_H1':
      return t('lessonAdmin.issue.W_H1');
    case 'W_HEADING_SKIP':
      return t('lessonAdmin.issue.W_HEADING_SKIP', {
        depth: str(p.depth),
        previous: str(p.previous),
      });
    case 'W_CODE_LANG':
      return t('lessonAdmin.issue.W_CODE_LANG');
    case 'W_HTML':
      return t('lessonAdmin.issue.W_HTML', { tag: str(p.tag) });
    case 'W_MISSING_ASSET':
      return t('lessonAdmin.issue.W_MISSING_ASSET', { name: str(p.name) });
    case 'W_ASSET_NAME':
      return t('lessonAdmin.issue.W_ASSET_NAME', { name: str(p.name) });
    case 'W_LARGE':
      return t('lessonAdmin.issue.W_LARGE');
    case 'W_TOC_LIMIT':
      return t('lessonAdmin.issue.W_TOC_LIMIT', { max: str(p.max) });
  }
}
