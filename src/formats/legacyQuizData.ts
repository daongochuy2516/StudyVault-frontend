// Đọc dữ liệu cũ `window.QUIZ_DATA` (trietgk1-assets/data.js) → SVQF v1. Đặc tả: 07-content-formats.md §1.7.
import { z } from 'zod';
import { absolutePosition, makeJsonIssue, normalizeText, parseJsonLenient } from './extractJson';
import { type FormatIssue, isErrorCode, pathToString } from './issues';
import {
  OPTION_LETTERS,
  SVQF_FORMAT,
  SVQF_VERSION,
  normalizeSectionKey,
  type SvqfDocument,
  type SvqfQuestion,
} from './svqf';

const PREFIX_RE =
  /^\s*(?:(?:window|globalThis|self)\s*\.\s*|(?:var|let|const)\s+)?QUIZ_DATA\s*=\s*/;

/** Văn bản trông như file `data.js` cũ (có gán `QUIZ_DATA =`). */
export function looksLikeLegacyJs(text: string): boolean {
  return PREFIX_RE.test(text.replace(/^\uFEFF/, ''));
}

/** Đối tượng có dạng `{ banks: [...] }` và không phải SVQF. */
export function isLegacyQuizObject(value: unknown): boolean {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return Array.isArray(v.banks) && v.format === undefined;
}

const legacyQuestionSchema = z.object({
  n: z.number().int().min(1).nullish(),
  q: z.string(),
  o: z.array(z.string()).max(OPTION_LETTERS.length, { error: 'E_OPTIONS_COUNT' }),
  a: z.number().int().min(0),
  k: z.unknown().optional(),
});

const legacyBankSchema = z.object({
  id: z.union([z.string(), z.number()]).nullish(),
  name: z.string(),
  desc: z.string().nullish(),
  qs: z.array(legacyQuestionSchema),
});

const legacySchema = z.object({ banks: z.array(legacyBankSchema).min(1, { error: 'E_REQUIRED' }) });

const fallbackError: z.core.$ZodErrorMap = (iss) => {
  if (iss.code === 'invalid_type' && iss.input === undefined) return 'E_REQUIRED';
  if (iss.code === 'too_big') return 'E_LIMIT';
  return 'E_INVALID';
};

export interface LegacyParseResult {
  data: SvqfDocument | null;
  errors: FormatIssue[];
}

/** Chuyển đối tượng `QUIZ_DATA` đã parse sang SVQF v1. */
export function legacyToSvqf(value: unknown): LegacyParseResult {
  const res = legacySchema.safeParse(value, { error: fallbackError });
  if (!res.success) {
    const errors = res.error.issues.map((iss): FormatIssue => ({
      code: isErrorCode(iss.message) ? iss.message : 'E_INVALID',
      path: pathToString(iss.path.filter((p) => typeof p !== 'symbol')),
      batch: 0,
    }));
    return { data: null, errors };
  }
  const errors: FormatIssue[] = [];
  const sections = res.data.banks.map((bank, bi) => {
    const rawKey = bank.id == null ? '' : String(bank.id);
    const key = normalizeSectionKey(rawKey);
    const questions = bank.qs.map((q, qi): SvqfQuestion => {
      const letter = OPTION_LETTERS[q.a];
      if (letter === undefined || q.a >= q.o.length) {
        errors.push({
          code: 'E_ANSWER_RANGE',
          path: pathToString(['banks', bi, 'qs', qi, 'a']),
          batch: 0,
          params: { letter: letter ?? String(q.a), optionCount: q.o.length },
        });
      }
      return {
        ...(q.n != null ? { n: q.n } : {}),
        stem: q.q,
        options: [...q.o],
        answer: letter ?? '',
        ...(q.k ? { lockOptions: true } : {}),
      };
    });
    return {
      ...(key ? { key } : {}),
      title: bank.name,
      ...(bank.desc ? { description: bank.desc } : {}),
      questions,
    };
  });
  if (errors.length > 0) return { data: null, errors };
  return { data: { format: SVQF_FORMAT, version: SVQF_VERSION, language: 'vi', sections }, errors };
}

/**
 * Đọc nội dung file `data.js` (`window.QUIZ_DATA = {...};`) hoặc JSON thuần `{ banks: [...] }`.
 * Kết quả là SVQF v1; cho qua `parseSvqf` để kiểm đầy đủ và ra ImportPayload.
 */
export function parseLegacyQuizData(input: string): LegacyParseResult {
  const text = normalizeText(input);
  const body = text.replace(PREFIX_RE, '').replace(/;\s*$/, '');
  const parsed = parseJsonLenient(body);
  if (!parsed.ok) {
    const offset = text.length - text.replace(PREFIX_RE, '').length;
    const pos = absolutePosition(text, offset, parsed.error.line, parsed.error.column);
    return {
      data: null,
      errors: [makeJsonIssue(text, 0, pos.line, pos.column, parsed.error.message)],
    };
  }
  return legacyToSvqf(parsed.value);
}
