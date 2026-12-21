// Điểm vào cho giao diện nhập quiz: văn bản dán / nội dung file → kết quả kiểm SVQF.
import { extractJson, normalizeText, type JsonIssue } from './extractJson';
import type { FormatIssue } from './issues';
import {
  isLegacyQuizObject,
  legacyToSvqf,
  looksLikeLegacyJs,
  parseLegacyQuizData,
} from './legacyQuizData';
import { SVAF_FORMAT } from './svaf';
import { SVQF_FORMAT, parseSvqf, type SvqfParseOptions, type SvqfParseResult } from './svqf';
import { latexRepairWarnings } from './warnings';

export * from './issues';
export * from './extractJson';
export * from './svqf';
export * from './warnings';
export * from './legacyQuizData';
export * from './svlf';
export * from './svaf';
export * from './jsonRepair';
export * from './markdownScan';

/**
 * Định dạng của một khối JSON đã bóc: SVQF (bộ câu hỏi), SVAF (bảng đáp án đề PDF), `QUIZ_DATA` cũ
 * (`{ banks }`), hoặc null khi không nhận ra.
 */
export function detectFormat(batch: unknown): 'svqf' | 'svaf' | 'legacy' | null {
  if (batch === null || typeof batch !== 'object' || Array.isArray(batch)) return null;
  const format = (batch as { format?: unknown }).format;
  if (format === SVQF_FORMAT) return 'svqf';
  if (format === SVAF_FORMAT) return 'svaf';
  if (isLegacyQuizObject(batch)) return 'legacy';
  return null;
}

export interface QuizInputResult extends SvqfParseResult {
  /** Nguồn nhận ra: SVQF hay `QUIZ_DATA` cũ. */
  source: 'svqf' | 'legacy';
  /** Văn bản đã chuẩn hoá (dòng/cột của E_JSON tính trên chuỗi này). */
  text: string;
}

const fail = (
  source: QuizInputResult['source'],
  text: string,
  errors: SvqfParseResult['errors'] | JsonIssue[],
): QuizInputResult => ({ source, text, data: null, errors, warnings: [], notes: [] });

/**
 * Nhận văn bản dán (câu trả lời của AI, có thể nhiều khối ```json) hoặc nội dung file `.json` / `data.js`.
 * `data.js` cũ và JSON `{ banks }` được chuyển sang SVQF trước khi kiểm.
 */
export function parseQuizInput(input: string, options: SvqfParseOptions = {}): QuizInputResult {
  if (looksLikeLegacyJs(input)) {
    const legacy = parseLegacyQuizData(input);
    const text = normalizeText(input);
    if (!legacy.data) return fail('legacy', text, legacy.errors);
    return { source: 'legacy', text, ...parseSvqf(legacy.data, options) };
  }

  const extracted = extractJson(input);
  if (extracted.errors.length > 0) return fail('svqf', extracted.text, extracted.errors);

  // Dán nhầm bảng đáp án SVAF vào trình nhập quiz: chỉ ra đúng chỗ (trình nhập đề PDF).
  const keyErrors: FormatIssue[] = extracted.batches.flatMap((b, i) =>
    detectFormat(b) === 'svaf'
      ? [{ code: 'E_FORMAT', path: 'format', batch: i, params: { reason: 'answer_key' } }]
      : [],
  );
  if (keyErrors.length > 0) return fail('svqf', extracted.text, keyErrors);

  if (extracted.batches.length === 1 && isLegacyQuizObject(extracted.batches[0])) {
    const legacy = legacyToSvqf(extracted.batches[0]);
    if (!legacy.data) return fail('legacy', extracted.text, legacy.errors);
    return { source: 'legacy', text: extracted.text, ...parseSvqf(legacy.data, options) };
  }
  const res = parseSvqf(extracted.batches, options);
  return {
    source: 'svqf',
    text: extracted.text,
    ...res,
    warnings: [...latexRepairWarnings(extracted.repairs), ...res.warnings],
  };
}
