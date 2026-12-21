// Tuỳ chọn của mẫu prompt: kiểm giá trị từ form / localStorage bằng zod, điền placeholder `{{tên}}`.
import { z } from 'zod';
import type { OptionValue, OptionValues, TemplateChoice, TemplateOption } from './types';

function optionSchema(option: TemplateOption): z.ZodType<OptionValue> {
  switch (option.kind) {
    case 'number':
      // Chỉ nhận số thật hoặc chuỗi số (ô nhập form); true, [5]… không bị ép thành số mà về mặc định.
      return z
        .union([z.number(), z.string().trim().min(1).transform(Number)])
        .pipe(z.number().int().min(option.min).max(option.max))
        .catch(option.default);
    case 'select': {
      const values = new Set(option.choices.map((c) => c.value));
      return z
        .string()
        .refine((v) => values.has(v))
        .catch(option.default);
    }
    case 'boolean':
      return z.boolean().catch(option.default);
    case 'text':
      return z
        .string()
        .transform((s) => s.replace(/\s+/g, ' ').trim().slice(0, option.maxLength).trim())
        .catch(option.default);
  }
}

/** Giá trị mặc định của mọi tuỳ chọn. */
export function defaultOptions(options: readonly TemplateOption[]): OptionValues {
  return Object.fromEntries(options.map((o) => [o.key, o.default]));
}

/** Giá trị hợp lệ cho mọi tuỳ chọn khai báo; thiếu / sai kiểu / ngoài phạm vi → mặc định. Khoá lạ bị bỏ. */
export function resolveOptions(
  options: readonly TemplateOption[],
  raw: Record<string, unknown> = {},
): OptionValues {
  const out: OptionValues = {};
  for (const o of options) {
    const value = Object.hasOwn(raw, o.key) ? raw[o.key] : undefined;
    out[o.key] = optionSchema(o).parse(value);
  }
  return out;
}

function findOption(options: readonly TemplateOption[], key: string): TemplateOption {
  const option = options.find((o) => o.key === key);
  if (!option) throw new Error(`Unknown template option: ${key}`);
  return option;
}

/** Đoạn prompt của lựa chọn đang chọn trong tuỳ chọn `select`. */
export function choiceText(
  options: readonly TemplateOption[],
  values: OptionValues,
  key: string,
): string {
  const option = findOption(options, key);
  if (option.kind !== 'select') throw new Error(`Option ${key} is not a select`);
  const choices: readonly TemplateChoice[] = option.choices;
  const choice = choices.find((c) => c.value === values[key]) ?? choices[0];
  if (!choice) throw new Error(`Option ${key} has no choices`);
  return choice.text;
}

const PLACEHOLDER_RE = /\{\{(\w+)\}\}/g;

/**
 * Thay `{{tên}}` bằng `vars[tên]` trong một lượt: giá trị đã chèn không bị quét lại, nên chữ người dùng
 * gõ (chủ đề, …) có `{{…}}` cũng không bị thay. Thiếu biến là lỗi lập trình → ném lỗi.
 */
export function fillTemplate(template: string, vars: Record<string, OptionValue>): string {
  return template.replace(PLACEHOLDER_RE, (_, name: string) => {
    if (!Object.hasOwn(vars, name)) throw new Error(`Missing template variable: ${name}`);
    return String(vars[name]);
  });
}
