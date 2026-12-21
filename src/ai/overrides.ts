// Mẫu prompt admin sửa trong web (P6-08, D-37): bản lưu ở bảng `prompt_overrides` ghi đè thân mẫu
// (`PromptTemplate.body`) trong code. Chỗ trống hợp lệ = khoá của `vars()`; phải giữ chỗ trống đặc tả
// (SPEC_SVQF / SPEC_SVLF) để Claude vẫn trả đúng định dạng. Bản ghi đè sai (chỗ trống lạ, thiếu đặc tả,
// mẫu không còn) bị bỏ qua: dùng bản trong code.
import { ALL_TEMPLATES } from './templates';
import type { PromptTemplate, TemplateId, TemplateOutput } from './templates/types';

/** Bản ghi đè đã qua zod (src/api/prompts.ts). */
export interface PromptOverride {
  templateId: string;
  body: string;
  /** `version` của mẫu trong code lúc sửa. */
  basedOnVersion: number;
  updatedAt?: string;
  updatedBy?: string | null;
}

/** Độ dài tối đa thân mẫu ghi đè (khớp CHECK của bảng). */
export const OVERRIDE_MAX_CHARS = 50_000;

const PLACEHOLDER_RE = /\{\{(\w+)\}\}/g;

/** Chỗ trống đặc tả bắt buộc theo định dạng đầu ra. */
export const REQUIRED_PLACEHOLDER: Record<TemplateOutput, string> = {
  svqf: 'SPEC_SVQF',
  svlf: 'SPEC_SVLF',
  svaf: 'SPEC_SVAF',
  pdf: 'SPEC_PDF',
};

/** Chỗ trống mỗi mẫu nhận (khoá của `vars()` với tuỳ chọn mặc định), theo thứ tự xuất hiện trong BODY. */
export function placeholdersOf(template: PromptTemplate): readonly string[] {
  const keys = Object.keys(template.vars());
  const inBody = placeholdersIn(template.body);
  return [...inBody.filter((k) => keys.includes(k)), ...keys.filter((k) => !inBody.includes(k))];
}

export const PLACEHOLDERS: Readonly<Record<TemplateId, readonly string[]>> = Object.fromEntries(
  ALL_TEMPLATES.map((t) => [t.id, placeholdersOf(t)]),
) as Record<TemplateId, readonly string[]>;

/** Tên chỗ trống `{{tên}}` có trong thân mẫu, không trùng, theo thứ tự xuất hiện. */
export function placeholdersIn(body: string): string[] {
  return [...new Set([...body.matchAll(PLACEHOLDER_RE)].map((m) => m[1]!))];
}

export interface OverrideCheck {
  /** Chỗ trống không có trong PLACEHOLDERS của mẫu (render sẽ lỗi). */
  unknown: string[];
  /** Chỗ trống đặc tả bắt buộc bị thiếu (null = có). */
  missingRequired: string | null;
  empty: boolean;
  tooLong: boolean;
  ok: boolean;
}

/** Kiểm thân mẫu ghi đè: chỗ trống ⊆ PLACEHOLDERS, có chỗ trống đặc tả, không rỗng, không quá dài. */
export function checkOverride(template: PromptTemplate, body: string): OverrideCheck {
  const allowed = new Set(placeholdersOf(template));
  const used = placeholdersIn(body);
  const unknown = used.filter((p) => !allowed.has(p));
  const required = REQUIRED_PLACEHOLDER[template.output];
  const missingRequired = used.includes(required) ? null : required;
  const empty = body.trim() === '';
  const tooLong = body.length > OVERRIDE_MAX_CHARS;
  return {
    unknown,
    missingRequired,
    empty,
    tooLong,
    ok: unknown.length === 0 && missingRequired === null && !empty && !tooLong,
  };
}

/** Code đã có bản mẫu mới hơn bản admin dựa vào lúc sửa. */
export function isOutdated(template: PromptTemplate, override: PromptOverride): boolean {
  return template.version > override.basedOnVersion;
}

/** Mẫu dùng bản ghi đè (nếu hợp lệ): body đổi, render dùng body đó. Bản sai → trả nguyên mẫu. */
export function withOverride(
  template: PromptTemplate,
  override: PromptOverride | undefined,
): PromptTemplate {
  if (!override || override.templateId !== template.id) return template;
  if (!checkOverride(template, override.body).ok) return template;
  const body = override.body;
  return {
    ...template,
    body,
    render: (opts, custom) => template.render(opts, custom ?? body),
  };
}

/** Bản ghi đè theo id mẫu; id lạ (mẫu đã bỏ khỏi code) bị bỏ qua. */
export function overridesById(
  overrides: readonly PromptOverride[] | undefined,
): Map<TemplateId, PromptOverride> {
  const known = new Set<string>(ALL_TEMPLATES.map((t) => t.id));
  const out = new Map<TemplateId, PromptOverride>();
  for (const o of overrides ?? []) {
    if (known.has(o.templateId)) out.set(o.templateId as TemplateId, o);
  }
  return out;
}

/** Áp các bản ghi đè hợp lệ lên danh sách mẫu (giữ thứ tự). */
export function applyOverrides(
  templates: readonly PromptTemplate[],
  overrides: readonly PromptOverride[] | undefined,
): PromptTemplate[] {
  const byId = overridesById(overrides);
  return templates.map((t) => withOverride(t, byId.get(t.id)));
}

/** Mẫu có đang dùng bản ghi đè hợp lệ không (ghi `source.override` khi lưu). */
export function usesOverride(
  template: PromptTemplate,
  overrides: readonly PromptOverride[] | undefined,
): boolean {
  const o = overridesById(overrides).get(template.id);
  return Boolean(o && checkOverride(template, o.body).ok);
}

// ---- So khác theo dòng (trang /admin/prompts) --------------------------------------------------

export type DiffLine = { kind: 'same' | 'add' | 'del'; text: string };

/**
 * So khác theo dòng giữa bản trong code (`from`) và bản sửa (`to`) bằng LCS. Đủ cho mẫu prompt
 * (vài trăm dòng); quá 2000 × 2000 dòng thì trả "xoá hết rồi thêm hết" để khỏi treo trình duyệt.
 */
export function diffLines(from: string, to: string): DiffLine[] {
  const a = from.split('\n');
  const b = to.split('\n');
  if (a.length * b.length > 4_000_000) {
    return [
      ...a.map((text) => ({ kind: 'del' as const, text })),
      ...b.map((text) => ({ kind: 'add' as const, text })),
    ];
  }
  const n = a.length;
  const m = b.length;
  // lcs[i][j] = độ dài LCS của a[i:] và b[j:].
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i]![j] =
        a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i]! });
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      out.push({ kind: 'del', text: a[i]! });
      i++;
    } else {
      out.push({ kind: 'add', text: b[j]! });
      j++;
    }
  }
  while (i < n) out.push({ kind: 'del', text: a[i++]! });
  while (j < m) out.push({ kind: 'add', text: b[j++]! });
  return out;
}
