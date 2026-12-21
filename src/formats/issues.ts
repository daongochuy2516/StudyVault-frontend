// Lỗi / cảnh báo khi kiểm định dạng nhập. Module thuần: chỉ trả mã + vị trí, giao diện tự dịch bằng t().
// Đặc tả mã: docs/project/baseline/07-content-formats.md §1.5.

export const ERROR_CODES = [
  'E_JSON',
  'E_FORMAT',
  'E_REQUIRED',
  'E_INVALID',
  'E_OPTIONS_COUNT',
  'E_ANSWER_RANGE',
  'E_ANSWER_TYPE',
  'E_EMPTY',
  'E_LIMIT',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const WARNING_CODES = [
  'W_DUP_STEM',
  'W_DUP_OPTION',
  'W_NUMBER_GAP',
  'W_PREFIX',
  'W_LOW_CONFIDENCE',
  'W_LOCK_SUGGEST',
  'W_MISSING_ASSET',
  'W_ANSWER_SKEW',
  // batch E (D-52, D-53)
  'W_ASSET_NAME',
  'W_LATEX_ESCAPE',
  'W_MATH_DELIM',
  'W_AI_ARTIFACT',
  'W_NUMERIC_VARIANT',
  'W_SHARED_EXPLANATION_ASSET',
  // Bảng đáp án SVAF (svaf.ts)
  'W_KEY_COUNT',
  'W_KEY_LABEL_DUP',
  'W_KEY_PAGE_RANGE',
  'W_KEY_ANSWER_PAGES',
] as const;
export type WarningCode = (typeof WARNING_CODES)[number];

export type IssueCode = ErrorCode | WarningCode;
export type IssueParams = Record<string, string | number | boolean>;

export interface FormatIssue {
  code: IssueCode;
  /** Đường dẫn kiểu `sections[0].questions[12].answer`; '' = cả tài liệu. */
  path: string;
  /**
   * Lô (khối JSON thứ mấy, từ 0) mà `path` trỏ vào. `null` = `path` trỏ vào dữ liệu đã gộp
   * (ImportPayload), dùng cho cảnh báo và ghi chú.
   */
  batch: number | null;
  params?: IssueParams;
  /** Thông điệp gốc (tiếng Anh, từ parser) để gỡ lỗi; không hiển thị thẳng cho người dùng. */
  detail?: string;
}

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value);
}

// ---- Đường dẫn --------------------------------------------------------------------------

export type PathSegment = string | number;

export function pathToString(segments: readonly PathSegment[]): string {
  let out = '';
  for (const s of segments) {
    if (typeof s === 'number') out += `[${s}]`;
    else out += out === '' ? s : `.${s}`;
  }
  return out;
}

export function parsePath(path: string): PathSegment[] {
  const out: PathSegment[] = [];
  for (const m of path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) {
    if (m[2] !== undefined) out.push(Number(m[2]));
    else if (m[1] !== undefined) out.push(m[1]);
  }
  return out;
}

/**
 * Trường SVQF (và trường `QUIZ_DATA` cũ đã quy về tên SVQF), cộng trường riêng của SVAF. Giao diện ánh
 * xạ sang nhãn qua t().
 */
export const ISSUE_FIELDS = [
  'format',
  'version',
  'title',
  'language',
  'sections',
  'key',
  'description',
  'questions',
  'n',
  'type',
  'stem',
  'options',
  'answer',
  'explanation',
  'lockOptions',
  'tags',
  'difficulty',
  'source',
  'confidence',
  'note',
  // SVAF (bảng đáp án đề PDF)
  'label',
  'page',
  'pages',
  'answerPages',
  'examCode',
  'count',
] as const;
export type IssueField = (typeof ISSUE_FIELDS)[number];

const LEGACY_FIELDS: Record<string, IssueField> = {
  banks: 'sections',
  id: 'key',
  name: 'title',
  desc: 'description',
  qs: 'questions',
  q: 'stem',
  o: 'options',
  a: 'answer',
  k: 'lockOptions',
};

function toField(name: string): IssueField | null {
  if ((ISSUE_FIELDS as readonly string[]).includes(name)) return name as IssueField;
  return LEGACY_FIELDS[name] ?? null;
}

/** Vị trí để hiển thị, số đếm từ 1: "Phần {section} · Câu {question} · {field} {index}". */
export interface IssueLocation {
  section: number | null;
  question: number | null;
  field: IssueField | null;
  /** Phần tử thứ mấy trong trường mảng (phương án, đáp án, thẻ), từ 1. */
  index: number | null;
}

export function describeIssuePath(path: string): IssueLocation {
  const segs = parsePath(path);
  const loc: IssueLocation = { section: null, question: null, field: null, index: null };
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (typeof s !== 'string') continue;
    const next = segs[i + 1];
    const field = toField(s);
    if ((field === 'sections' || field === 'questions') && typeof next === 'number') {
      if (field === 'sections') loc.section = next + 1;
      else loc.question = next + 1;
      i++;
      continue;
    }
    loc.field = field;
    loc.index = typeof next === 'number' ? next + 1 : null;
    if (typeof next === 'number') i++;
  }
  return loc;
}
