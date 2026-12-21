// Điểm vào cho giao diện nhập quiz: văn bản dán / nội dung file → kết quả kiểm SVQF.
import { extractJson, normalizeText, type JsonIssue } from './extractJson';
import {
  isLegacyQuizObject,
  legacyToSvqf,
  looksLikeLegacyJs,
  parseLegacyQuizData,
} from './legacyQuizData';
import { parseSvqf, type SvqfParseOptions, type SvqfParseResult } from './svqf';

export * from './issues';
export * from './extractJson';
export * from './svqf';
export * from './warnings';
export * from './legacyQuizData';
export * from './svlf';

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
 * Nhận văn bản dán (câu trả lời của Claude, có thể nhiều khối ```json) hoặc nội dung file `.json` / `data.js`.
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

  if (extracted.batches.length === 1 && isLegacyQuizObject(extracted.batches[0])) {
    const legacy = legacyToSvqf(extracted.batches[0]);
    if (!legacy.data) return fail('legacy', extracted.text, legacy.errors);
    return { source: 'legacy', text: extracted.text, ...parseSvqf(legacy.data, options) };
  }
  return { source: 'svqf', text: extracted.text, ...parseSvqf(extracted.batches, options) };
}
