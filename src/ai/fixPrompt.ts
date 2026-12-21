// Prompt sửa lỗi tự sinh từ kết quả kiểm SVQF (08 §4.7). Nội dung gửi Claude, không qua t().
// Lỗi được nhóm theo phần / câu và gọi bằng "key" của phần + "n" của câu, để khi dán kết quả sửa,
// wizard thay đúng các câu trùng (key + n).
import type { ImportPayload } from '../features/quiz/types';
import {
  OPTION_LETTERS,
  SVQF_FORMAT,
  SVQF_LIMITS,
  SVQF_VERSION,
  describeIssuePath,
  type FormatIssue,
  type IssueLocation,
} from '../formats';
import { SPEC_SVQF_RULES_SHORT } from './templates/specs';

/** Số lỗi tối đa trong một prompt; còn nữa thì gửi ở prompt sau. */
export const FIX_PROMPT_MAX_ISSUES = 50;

const FENCE = '```';

export interface FixPromptContext {
  /** Các lô đã bóc (`extractJson().batches`), nơi `batch` của lỗi trỏ vào; dùng để lấy "key" và "n". */
  batches?: readonly unknown[];
  /** Dữ liệu đã gộp, nơi cảnh báo (`batch: null`) trỏ vào. */
  payload?: ImportPayload | null;
  /** Mặc định FIX_PROMPT_MAX_ISSUES. */
  maxIssues?: number;
}

export interface FixPrompt {
  /** '' khi không có lỗi nào. */
  text: string;
  /** Lỗi đã đưa vào prompt, theo thứ tự hiển thị. */
  included: FormatIssue[];
  /** Lỗi chưa đưa vào; gọi lại `buildFixPrompt(remaining, …)` để tạo prompt tiếp theo. */
  remaining: FormatIssue[];
}

// ---- Vị trí ------------------------------------------------------------------------------

interface Located {
  issue: FormatIssue;
  order: number;
  loc: IssueLocation;
  /** Nhãn nhóm cấp 1: phần, hoặc khối JSON / toàn bộ kết quả với lỗi không thuộc phần nào. */
  group: string;
  /** Nhãn nhóm cấp 2: câu; null = lỗi của cả phần / cả khối. */
  question: string | null;
}

const record = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const at = (v: unknown, i: number): unknown => (Array.isArray(v) ? v[i] : undefined);

const nonEmpty = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : null;

const positiveInt = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 ? v : null;

interface SectionInfo {
  key: string | null;
  title: string | null;
}

/** "key" / "title" của phần thứ `si` và "n" của câu thứ `qi` (từ 0), tra trong lô gốc hoặc payload. */
function lookup(
  issue: FormatIssue,
  si: number,
  qi: number | null,
  ctx: FixPromptContext,
): SectionInfo & { n: number | null } {
  if (issue.batch === null) {
    const s = ctx.payload?.sections[si];
    const q = qi === null ? undefined : s?.questions[qi];
    return { key: nonEmpty(s?.key), title: nonEmpty(s?.title), n: positiveInt(q?.number) };
  }
  const section = record(at(record(ctx.batches?.[issue.batch])?.sections, si));
  const question = qi === null ? null : record(at(section?.questions, qi));
  return {
    key: nonEmpty(section?.key),
    title: nonEmpty(section?.title),
    n: positiveInt(question?.n),
  };
}

function sectionLabel(info: SectionInfo, si: number, batchSuffix: string): string {
  if (info.key) return `Phần "${info.key}"`;
  if (info.title) return `Phần "${info.title}" (chưa có "key")${batchSuffix}`;
  return `Phần thứ ${si + 1}${batchSuffix}`;
}

function questionLabel(n: number | null, qi: number): string {
  return n !== null ? `Câu ${n}` : `Câu thứ ${qi + 1} trong phần (chưa có "n")`;
}

function locate(issue: FormatIssue, order: number, ctx: FixPromptContext): Located {
  const loc = describeIssuePath(issue.path);
  if (loc.section === null) {
    const group =
      issue.batch === null ? 'Toàn bộ kết quả' : `Khối ${FENCE}json thứ ${issue.batch + 1}`;
    return { issue, order, loc, group, question: null };
  }
  const si = loc.section - 1;
  const qi = loc.question === null ? null : loc.question - 1;
  const info = lookup(issue, si, qi, ctx);
  const multiBatch = issue.batch !== null && (ctx.batches?.length ?? 0) > 1;
  const suffix = multiBatch ? ` của khối ${FENCE}json thứ ${(issue.batch ?? 0) + 1}` : '';
  return {
    issue,
    order,
    loc,
    group: sectionLabel(info, si, suffix),
    question: qi === null ? null : questionLabel(info.n, qi),
  };
}

/** Lỗi chung trước, rồi theo lô, phần, câu; cùng chỗ thì giữ thứ tự gốc. */
function compareLocated(a: Located, b: Located): number {
  const rank = (x: Located) => [
    x.loc.section === null ? 0 : 1,
    x.issue.batch ?? -1,
    x.loc.section ?? 0,
    x.loc.question ?? 0,
    x.order,
  ];
  const ra = rank(a);
  const rb = rank(b);
  for (let i = 0; i < ra.length; i++) {
    const d = (ra[i] ?? 0) - (rb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

// ---- Mô tả từng lỗi ------------------------------------------------------------------------

const quote = (field: string | null, path: string) => `"${field ?? path}"`;

const letterAt = (index: number | null) =>
  index === null ? null : (OPTION_LETTERS[index - 1] ?? `thứ ${index}`);

const num = (v: unknown): number | null => (typeof v === 'number' ? v : null);

const ARRAY_FIELDS = new Set(['sections', 'questions', 'options', 'tags']);

function elementName(field: string | null, index: number): string {
  if (field === 'options') return `phương án ${letterAt(index) ?? index}`;
  if (field === 'answer') return `phần tử thứ ${index} của "answer"`;
  if (field === 'tags') return `thẻ thứ ${index}`;
  return `phần tử thứ ${index} của "${field ?? ''}"`;
}

function invalidText(loc: IssueLocation, path: string): string {
  switch (loc.field) {
    case 'type':
      return '"type" chỉ được là "single", "multiple", "true_false" hoặc "short_text"';
    case 'n':
      return `"n" phải là số nguyên từ 1 đến ${SVQF_LIMITS.number}`;
    case 'difficulty':
      return '"difficulty" chỉ được là 1, 2 hoặc 3';
    case 'confidence':
      return '"confidence" chỉ được là "low" (câu chắc chắn thì bỏ trường này)';
    case 'language':
      return '"language" phải là mã ngôn ngữ như "vi", "en"';
    case 'lockOptions':
      return '"lockOptions" phải là true hoặc false';
    default:
      if (loc.index !== null) return `${elementName(loc.field, loc.index)} phải là chuỗi`;
      return `${quote(loc.field, path)} sai kiểu dữ liệu`;
  }
}

function limitText(loc: IssueLocation, path: string, p: Record<string, unknown>): string {
  const max = num(p.max);
  const count = num(p.count);
  if (path === '' && count !== null) {
    return `tổng cộng ${count} câu, vượt giới hạn ${max ?? SVQF_LIMITS.questionsPerImport} câu một lần nhập; chia nhỏ tài liệu`;
  }
  if (loc.field === 'sections' && loc.section === null) {
    return `có ${count ?? 'quá nhiều'} phần, tối đa ${max ?? SVQF_LIMITS.sections} phần`;
  }
  if (loc.field === 'n') return `"n" lớn hơn ${max ?? SVQF_LIMITS.number}`;
  if (loc.field === 'answer' && loc.index === null) {
    return `có ${count ?? 'quá nhiều'} đáp án chấp nhận, tối đa ${max ?? SVQF_LIMITS.shortTextAnswers}`;
  }
  if (loc.field === 'tags' && loc.index === null) {
    return `quá ${max ?? SVQF_LIMITS.tags} thẻ`;
  }
  const name = loc.index !== null ? elementName(loc.field, loc.index) : quote(loc.field, path);
  return max !== null ? `${name} dài quá ${max} ký tự, hãy rút gọn` : `${name} vượt giới hạn`;
}

function answerTypeText(loc: IssueLocation, p: Record<string, unknown>): string {
  if (p.reason === 'duplicate') return `"answer" có chữ "${String(p.letter)}" lặp lại`;
  switch (p.expected) {
    case 'letters':
      return '"type" là "multiple" nhưng "answer" không phải mảng chữ cái (ví dụ ["A", "C"])';
    case 'boolean':
      return '"type" là "true_false" nhưng "answer" không phải true/false';
    case 'strings':
      return '"type" là "short_text" nhưng "answer" không phải mảng chuỗi đáp án chấp nhận';
    default:
      return loc.index !== null
        ? `${elementName('answer', loc.index)} không phải một chữ cái ${OPTION_LETTERS[0]}–${OPTION_LETTERS[SVQF_LIMITS.maxOptions - 1]}`
        : '"answer" phải là MỘT chữ cái (ví dụ "B"); nhiều đáp án đúng thì đặt "type": "multiple"';
  }
}

function jsonText(issue: FormatIssue): string {
  // `batch: null` chỉ đến từ nhánh "không tìm thấy JSON" của extractJson; khi đó `context` là vài dòng
  // đầu của bài dán (thường là lời Claude), không phải chỗ lỗi cú pháp.
  if (issue.batch === null) return `không tìm thấy khối ${FENCE}json nào`;
  const ctx = (issue as { context?: { line: number; text: string }[] }).context;
  const line = (issue as { line?: number }).line;
  const near = ctx
    ?.find((c) => c.line === line)
    ?.text.trim()
    .slice(0, 120);
  return near
    ? `không phải JSON hợp lệ, lỗi cú pháp ở dòng «${near}»`
    : 'không phải JSON hợp lệ (lỗi cú pháp)';
}

function payloadLabel(ctx: FixPromptContext, section: number, question: number): string {
  const s = ctx.payload?.sections[section - 1];
  const n = positiveInt(s?.questions[question - 1]?.number);
  const sLabel = s?.key ? `phần "${s.key}"` : `phần thứ ${section}`;
  return `${sLabel}, ${n !== null ? `câu ${n}` : `câu thứ ${question}`}`;
}

function describeIssue(item: Located, ctx: FixPromptContext): string {
  const { issue, loc } = item;
  const p: Record<string, unknown> = issue.params ?? {};
  const field = quote(loc.field, issue.path);
  switch (issue.code) {
    case 'E_JSON':
      return jsonText(issue);
    case 'E_FORMAT':
      if (loc.field === 'format') return `"format" phải là "${SVQF_FORMAT}"`;
      if (loc.field === 'version') return `"version" phải là ${SVQF_VERSION}`;
      return `không phải SVQF: phải là object có "format": "${SVQF_FORMAT}" và "version": ${SVQF_VERSION}`;
    case 'E_REQUIRED':
      if (loc.index === null && loc.field !== null && ARRAY_FIELDS.has(loc.field)) {
        return `thiếu ${field} hoặc ${field} rỗng`;
      }
      return `thiếu ${field}`;
    case 'E_INVALID':
      return invalidText(loc, issue.path);
    case 'E_OPTIONS_COUNT':
      return `có ${String(p.count)} phương án, cần từ ${String(p.min ?? SVQF_LIMITS.minOptions)} đến ${String(p.max ?? SVQF_LIMITS.maxOptions)}`;
    case 'E_ANSWER_RANGE':
      return `"answer" là "${String(p.letter)}" nhưng chỉ có ${String(p.optionCount)} phương án`;
    case 'E_ANSWER_TYPE':
      return answerTypeText(loc, p);
    case 'E_EMPTY':
      if (p.reason === 'normalized') {
        const where = loc.index !== null ? elementName(loc.field, loc.index) : field;
        return `${where} chỉ có dấu kết hợp hoặc ký tự vô hình; khi chấm các ký tự đó bị bỏ nên đáp án thành rỗng, không ai gõ khớp được`;
      }
      if (loc.index !== null) return `${elementName(loc.field, loc.index)} rỗng`;
      return loc.field === 'stem' ? '"stem" (đề bài) rỗng' : `${field} rỗng`;
    case 'E_LIMIT':
      return limitText(loc, issue.path, p);
    case 'W_DUP_STEM':
      if (p.existing) return 'đề trùng với một câu đã có trong quiz; soạn câu khác hoặc bỏ câu này';
      if (typeof p.section === 'number' && typeof p.question === 'number') {
        return `đề trùng với ${payloadLabel(ctx, p.section, p.question)}`;
      }
      return 'đề trùng với một câu khác';
    case 'W_DUP_OPTION':
      return `phương án ${letterAt(loc.index) ?? '?'} trùng với phương án ${letterAt(num(p.other)) ?? '?'}`;
    case 'W_NUMBER_GAP':
      return p.reason === 'duplicate'
        ? `"n" = ${String(p.n)} bị trùng trong phần`
        : `"n" là ${String(p.n)}, đáng lẽ là ${String(p.expected)}; kiểm tra có sót câu không`;
    case 'W_PREFIX':
      return 'phương án còn tiền tố "A.", "B)"…; hãy bỏ tiền tố';
    case 'W_LOW_CONFIDENCE':
      return 'đang để "confidence": "low"; kiểm tra lại đáp án, chắc chắn thì bỏ "confidence" và "note"';
    case 'W_LOCK_SUGGEST':
      return 'có phương án kiểu "Tất cả đều đúng" / "Cả A và B" nhưng chưa có "lockOptions": true';
    case 'W_MISSING_ASSET': {
      const where = loc.index !== null ? elementName(loc.field, loc.index) : field;
      return `${where} dùng ảnh "asset:${String(p.name)}" chưa có; bỏ ảnh hoặc ghi đúng tên tệp`;
    }
    case 'W_ANSWER_SKEW':
      return `đáp án đúng dồn vào "${String(p.letter)}" (${String(p.percent)}% số câu "single"); đổi thứ tự phương án của một số câu (sửa "answer" theo) để đáp án phân bố đều và gửi lại các câu đã đổi`;
  }
}

// ---- Ghép prompt -----------------------------------------------------------------------------

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Cùng lô, phần, câu (lỗi đã sắp nên các lỗi của một câu nằm liền nhau). */
const unitKey = (x: Located) => `${x.issue.batch}|${x.loc.section}|${x.loc.question}`;

/**
 * Vị trí cắt ≤ `max` không chia đôi lỗi của một câu: Claude gửi lại cả câu và wizard thay cả câu theo
 * key + n, nên lỗi để lại cho prompt sau sẽ bị câu "đã sửa" đè mất. Câu đầu tiên đã nhiều hơn `max`
 * lỗi thì lấy trọn câu đó.
 */
function cutIndex(sorted: readonly Located[], max: number): number {
  if (sorted.length <= max) return sorted.length;
  const keys = sorted.map(unitKey);
  const key = keys[max];
  let cut = max;
  while (cut > 0 && keys[cut - 1] === key) cut--;
  if (cut > 0) return cut;
  cut = max;
  while (cut < keys.length && keys[cut] === key) cut++;
  return cut;
}

/**
 * Prompt nhờ Claude gửi lại CHỈ các câu bị lỗi đã sửa (giữ "key" của phần và "n" của câu).
 * Tối đa `maxIssues` lỗi một lần, không tách lỗi của một câu ra hai prompt; phần còn lại trả trong
 * `remaining` và được nhắc "sẽ gửi sau".
 */
export function buildFixPrompt(
  issues: readonly FormatIssue[],
  context: FixPromptContext = {},
): FixPrompt {
  if (issues.length === 0) return { text: '', included: [], remaining: [] };
  const max = Math.max(1, Math.floor(context.maxIssues ?? FIX_PROMPT_MAX_ISSUES));
  const sorted = issues.map((issue, i) => locate(issue, i, context)).sort(compareLocated);
  const cut = cutIndex(sorted, max);
  const shown = sorted.slice(0, cut);
  const rest = sorted.slice(cut);

  // Nhóm: phần → câu → các mô tả. Map giữ thứ tự xuất hiện đầu tiên.
  const groups = new Map<string, Map<string | null, string[]>>();
  for (const item of shown) {
    const byQuestion = groups.get(item.group) ?? new Map<string | null, string[]>();
    groups.set(item.group, byQuestion);
    const list = byQuestion.get(item.question) ?? [];
    byQuestion.set(item.question, list);
    const text = describeIssue(item, context);
    if (!list.includes(text)) list.push(text);
  }

  const lines: string[] = [];
  for (const [group, byQuestion] of groups) {
    lines.push(`${group}:`);
    for (const [question, texts] of byQuestion) {
      const body = texts.join('; ');
      lines.push(question === null ? `- ${capitalize(body)}.` : `- ${question}: ${body}.`);
    }
  }
  if (rest.length > 0) lines.push(`… và ${rest.length} lỗi khác, sẽ gửi sau.`);

  const wholeBlock = shown.some((x) => x.loc.section === null && x.issue.code.startsWith('E_'));
  const intro = [
    `Kết quả SVQF bạn gửi có lỗi. Hãy gửi lại CHỈ những câu bị lỗi đã sửa, giữ nguyên "key" của phần và "n" của câu, theo đúng định dạng SVQF v${SVQF_VERSION} (khối ${FENCE}json đầy đủ có "format", "version", "sections"; mỗi phần ghi lại "key" và "title" như cũ).`,
    ...(wholeBlock
      ? ['Lỗi thuộc cả một khối JSON (không chỉ một câu): gửi lại đầy đủ khối đó, đã sửa.']
      : []),
  ];

  const text = [
    intro.join('\n'),
    `LỖI CẦN SỬA:\n${lines.join('\n')}`,
    `Nhắc lại quy tắc:\n${SPEC_SVQF_RULES_SHORT}`,
  ].join('\n\n');
  return { text, included: shown.map((x) => x.issue), remaining: rest.map((x) => x.issue) };
}
