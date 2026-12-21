// Câu hỏi `:::quiz` viết thẳng (inline) trong bài học SVLF v2 (P6-16, 07 §2.7): kiểm JSON bằng chính
// schema câu hỏi của SVQF (svqfQuestionSchema) rồi đổi sang dạng của engine quiz. Trình soạn (cảnh
// báo W_QUIZ_*, svlf.ts) và trình đọc (QuizEmbed) dùng chung hàm này nên cái gì kiểm qua thì hiện
// được, và ngược lại.
import { z } from 'zod';
import type { QuizQuestion } from '../features/quiz/types';
import { type ErrorCode, type IssueParams, isErrorCode, pathToString } from './issues';
import { svqfQuestionSchema, toImportQuestion } from './svqf';
import { hasOptionPrefixes } from './warnings';

export interface InlineQuestionIssue {
  code: ErrorCode;
  /** Trường trong câu (`answer`, `options[2]`); '' = cả câu. */
  path: string;
  params?: IssueParams;
  /** Dòng (từ 0) trong văn bản JSON, nếu đoán được. */
  line: number | null;
}

export type InlineQuestionResult =
  | { ok: true; question: QuizQuestion }
  | { ok: false; kind: 'json'; line: number | null; detail: string }
  | { ok: false; kind: 'question'; issues: InlineQuestionIssue[] };

const errorMap: z.core.$ZodErrorMap = (iss) => {
  if (iss.code === 'invalid_type' && iss.input === undefined) return 'E_REQUIRED';
  if (iss.code === 'too_big') return 'E_LIMIT';
  return 'E_INVALID';
};

function issueParams(iss: z.core.$ZodIssue): IssueParams | undefined {
  if (iss.code === 'custom') return iss.params as IssueParams | undefined;
  if (iss.code === 'too_big') return { max: Number(iss.maximum) };
  if (iss.code === 'too_small') return { min: Number(iss.minimum) };
  return undefined;
}

/** Dòng (từ 0) của vị trí ký tự `pos` trong `text`. */
function lineAt(text: string, pos: number): number {
  let n = 0;
  for (let i = 0; i < pos && i < text.length; i++) if (text[i] === '\n') n++;
  return n;
}

/** Vị trí lỗi trong thông điệp của JSON.parse (V8: "at position 12", Firefox: "line 2 column 3"). */
function jsonErrorLine(text: string, message: string): number | null {
  const pos = /position (\d+)/.exec(message);
  if (pos) return lineAt(text, Number(pos[1]));
  const lc = /line (\d+) column/.exec(message);
  if (lc) return Math.max(0, Number(lc[1]) - 1);
  return null;
}

/** Dòng (từ 0) đầu tiên có khoá `"key":` (để báo lỗi của trường đó gần đúng chỗ). */
function keyLine(text: string, key: string): number | null {
  const re = new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*:`);
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) if (re.test(lines[i] ?? '')) return i;
  return null;
}

/** Chuẩn hoá NFC mọi chuỗi (dữ liệu dán từ PDF hay ở dạng NFD), không đụng prototype. */
function deepNfc(value: unknown): unknown {
  if (typeof value === 'string') return value.normalize('NFC');
  if (Array.isArray(value)) return value.map(deepNfc);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      Object.defineProperty(out, k, {
        value: deepNfc(v),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return out;
  }
  return value;
}

/** Id ổn định cho câu inline (theo nội dung JSON), để React và trạng thái trả lời không lẫn câu. */
function inlineId(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `inline-${h.toString(36)}`;
}

/** Kiểm một câu SVQF dạng JSON (văn bản bên trong khối `:::quiz` inline). */
export function parseInlineQuestion(json: string): InlineQuestionResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json) as unknown;
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return { ok: false, kind: 'json', line: jsonErrorLine(json, detail), detail };
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, kind: 'json', line: 0, detail: 'not an object' };
  }
  const res = svqfQuestionSchema.safeParse(deepNfc(raw), { error: errorMap });
  if (!res.success) {
    const issues = res.error.issues.map((iss): InlineQuestionIssue => {
      const segs = iss.path.filter((p): p is string | number => typeof p !== 'symbol');
      const key = typeof segs[0] === 'string' ? segs[0] : null;
      const issue: InlineQuestionIssue = {
        code: isErrorCode(iss.message) ? iss.message : 'E_INVALID',
        path: pathToString(segs),
        line: key ? keyLine(json, key) : null,
      };
      const params = issueParams(iss);
      if (params) issue.params = params;
      return issue;
    });
    return { ok: false, kind: 'question', issues };
  }
  const q = toImportQuestion(res.data);
  return {
    ok: true,
    question: {
      id: inlineId(json),
      section_id: '',
      number: q.number ?? 0,
      type: q.type,
      stem_md: q.stem_md,
      options: q.options,
      answer: q.answer,
      explanation_md: q.explanation_md,
      lock_options: q.lock_options,
      tags: q.tags,
      difficulty: q.difficulty,
      source_ref: q.source_ref,
      sort_order: 0,
      flags: [],
    },
  };
}

/**
 * Lệnh LaTeX mà một dấu `\` trong chuỗi JSON biến thành escape hợp lệ, nên JSON.parse không báo lỗi
 * mà công thức hỏng lặng lẽ: `\b \f \r \t` + chữ (`\frac` → form feed + "rac", `\times`, `\beta`,
 * `\right`…) và `\n` + tên lệnh LaTeX bắt đầu bằng n (`\neq`, `\nabla`; `\n` + chữ khác thường là
 * xuống dòng thật nên chỉ bắt danh sách này). Escape không hợp lệ (`\cdot`, `\sqrt`) đã là W_QUIZ_JSON.
 * Dãy `\` lẻ mới là escape (`\\frac` là đúng). Sau tên lệnh không được là chữ / dấu tổ hợp (tiếng Việt
 * NFD như "\nếu" không bị bắt nhầm).
 */
const LATEX_ESCAPE_RE =
  /(?<!\\)(?:\\\\)*\\([bfrt][A-Za-z]+|n(?:abla|eq|e|eg|u|i|ot|otin|leq|geq|less|gtr|mid|parallel|subseteq|supseteq|exists|ewline|cong|sim|olimits|earrow|warrow|atural|leftarrow|rightarrow|Leftarrow|Rightarrow|leftrightarrow|prec|succ|vdash)(?![\p{L}\p{M}]))/gu;

/** Cảnh báo thêm cho một câu inline đã đọc được JSON (trình soạn; trình đọc không dùng). */
export type InlineQuestionLint =
  { kind: 'escape'; line: number; seq: string } | { kind: 'prefix'; line: number };

/**
 * Lỗi mà JSON.parse và schema không bắt: dấu `\` LaTeX viết một lần thành escape JSON (báo lần đầu
 * trong khối, `seq` = lệnh như người soạn viết, vd. `\frac`), phương án còn tiền tố "A." / "B)" (như
 * W_PREFIX của SVQF; trình đọc hiện chữ cái hai lần). `question`: kết quả của parseInlineQuestion nếu ok.
 */
export function lintInlineQuestion(
  json: string,
  question: QuizQuestion | null,
): InlineQuestionLint[] {
  const out: InlineQuestionLint[] = [];
  LATEX_ESCAPE_RE.lastIndex = 0;
  const hit = LATEX_ESCAPE_RE.exec(json);
  if (hit) {
    const seq = `\\${hit[1] ?? ''}`;
    out.push({ kind: 'escape', line: lineAt(json, hit.index + hit[0].length - seq.length), seq });
  }
  if (
    question &&
    (question.type === 'single' || question.type === 'multiple') &&
    hasOptionPrefixes(question.options)
  ) {
    out.push({ kind: 'prefix', line: keyLine(json, 'options') ?? 0 });
  }
  return out;
}
