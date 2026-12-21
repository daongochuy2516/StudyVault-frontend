// Sửa dấu `\` của LaTeX viết một lần trong chuỗi JSON trước khi parse (D-52, 07 §1.6 bước 1b).
//
// AI hay viết "$\frac{1}{2}$" thay vì "$\\frac{1}{2}$". JSON.parse đọc `\f` thành ký tự form feed
// (công thức hỏng mà không báo lỗi); JSON5 đọc escape lạ (`\s`, `\c`…) thành chữ trơn, mất dấu `\`.
// Hàm này quét văn bản, chỉ trong chuỗi ("…" và '…' của JSON5), và nhân đôi các dấu `\` chắc chắn là
// của LaTeX. Escape hợp lệ của JSON (`\"`, `\\`, `\/`, `\uXXXX`, `\n` ngoài công thức…) giữ nguyên.
//
// Luật cho `\` + c (07 §1.6):
//  - c là `"`, `'`, `\`, `/`, hoặc xuống dòng (nối dòng JSON5): escape hợp lệ, giữ nguyên.
//  - c = `u` + 4 chữ số hex: hợp lệ. `u` không kèm hex (`\underline`, `\uparrow`): nhân đôi.
//  - c là `b`, `f` + thêm ít nhất một chữ cái ASCII (`\frac`, `\beta`, `\binom`, `\forall`): nhân đôi ở mọi chỗ.
//  - c là `r`, `t` + chữ cái (`\times`, `\theta`, `\text`, `\right`): nhân đôi chỉ trong công thức.
//  - c = `n` + một lệnh LaTeX bắt đầu bằng n (`\neq`, `\nabla`, `\notin`…), không có chữ dính sau: chỉ
//    trong công thức.
//  - c khác (`\c`, `\s`, `\a`, `\{`, `\,`, `\$`, `\v`, `\x`, chữ số, khoảng trắng…): escape sai của JSON,
//    nhân đôi. `\$` thành `\$` sau khi parse, đúng là ký hiệu đô la thoát của Markdown.
// Công thức: `$` hoặc `$$` bật / tắt; `$` đứng sau một dấu `\` (đã giải mã) không phải dấu công thức.
//
// Hai luật `r`/`t`/`n` ở trên là "mơ hồ": trong JSON viết đúng, `\n` + `u` là xuống dòng rồi chữ u (công
// thức hiển thị `$$` đứng riêng dòng, đúng kiểu web tự xuất ra), không phải `\nu`. Nên chúng chỉ áp dụng
// theo dấu hiệu của cả đoạn văn bản:
//  - có cặp `\\` + chữ cái (người viết đã nhân đôi đúng) và không có chỗ sửa chắc chắn nào: bỏ hết luật mơ hồ;
//  - có chỗ sửa chắc chắn và không có cặp `\\` + chữ: người viết dùng một dấu `\`, áp dụng hết;
//  - còn lại (không có dấu hiệu nào, hoặc lẫn cả hai): áp dụng, trừ `\n` ngay sau `$$` mở công thức
//    (gần như luôn là xuống dòng).
// Rủi ro còn lại (critique #20): `$` tiền tệ làm "trong công thức" bật nhầm tới hết chuỗi; cảnh báo
// W_LATEX_ESCAPE đưa người soạn tới bước xem trước.

export interface LatexRepair {
  /** Lệnh như người viết, vd. `\frac` (tối đa 24 ký tự). */
  seq: string;
  /** Vị trí của dấu `\` trong văn bản gốc. */
  offset: number;
  /** Dòng (từ 1) trong văn bản gốc. */
  line: number;
}

interface Candidate extends LatexRepair {
  /** Luật mơ hồ (`r`/`t`/`n` + chữ trong công thức). */
  ambiguous: boolean;
  /** `\n` ngay sau `$$` mở công thức. */
  afterDisplayOpen: boolean;
}

export interface LatexRepairResult {
  /** Văn bản đã sửa (chỉ thêm dấu `\`, không thêm / bớt dòng). */
  text: string;
  repairs: LatexRepair[];
}

/** Lệnh LaTeX bắt đầu bằng `n` (sau `\`), như LATEX_ESCAPE_RE của quizEmbed.ts. */
const N_COMMANDS = [
  'abla',
  'eq',
  'e',
  'eg',
  'u',
  'i',
  'ot',
  'otin',
  'leq',
  'geq',
  'less',
  'gtr',
  'mid',
  'parallel',
  'subseteq',
  'supseteq',
  'exists',
  'ewline',
  'cong',
  'sim',
  'olimits',
  'earrow',
  'warrow',
  'atural',
  'leftarrow',
  'rightarrow',
  'Leftarrow',
  'Rightarrow',
  'leftrightarrow',
  'prec',
  'succ',
  'vdash',
];
const N_COMMAND_RE = new RegExp(`^(?:${N_COMMANDS.join('|')})(?![\\p{L}\\p{M}])`, 'u');

const isAsciiLetter = (c: string | undefined) => c !== undefined && /^[A-Za-z]$/.test(c);
const HEX4_RE = /^[0-9a-fA-F]{4}$/;

function commandAt(source: string, slash: number): string {
  let end = slash + 2;
  while (end < source.length && end - slash < 24 && isAsciiLetter(source[end])) end++;
  return source.slice(slash, Math.max(end, slash + 2));
}

/** Nhân đôi các dấu `\` của LaTeX trong chuỗi JSON / JSON5. Văn bản không có `\` trả nguyên. */
export function repairJsonLatex(source: string): LatexRepairResult {
  if (!source.includes('\\')) return { text: source, repairs: [] };
  const candidates: Candidate[] = [];
  /** Số cặp `\\` theo sau là chữ cái ASCII (LaTeX đã nhân đôi đúng). */
  let doubled = 0;
  let line = 1;
  /** Dấu nháy của chuỗi đang mở; null = ngoài chuỗi. */
  let quote: string | null = null;
  let inMath = false;
  /** Ký tự đã giải mã ngay trước là dấu `\` (từ cặp `\\`): `$` sau nó không phải dấu công thức. */
  let escapedBackslash = false;
  /** Vị trí ngay sau dấu `$$` vừa mở công thức (-1 nếu không có). */
  let displayOpenEnd = -1;

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\n') line++;
    if (quote === null) {
      if (c === '"' || c === "'") {
        quote = c;
        inMath = false;
        escapedBackslash = false;
      } else if (c === '/' && source[i + 1] === '/') {
        const nl = source.indexOf('\n', i);
        if (nl === -1) break;
        i = nl - 1;
      } else if (c === '/' && source[i + 1] === '*') {
        const close = source.indexOf('*/', i + 2);
        if (close === -1) break;
        for (let k = i; k < close; k++) if (source[k] === '\n') line++;
        i = close + 1;
      }
      continue;
    }
    // Trong chuỗi.
    if (c === '\n') {
      // Chuỗi JSON không chứa xuống dòng trơn: coi như chuỗi đã hỏng, thoát để không lệch cả phần sau.
      quote = null;
      continue;
    }
    if (c === quote) {
      quote = null;
      continue;
    }
    if (c === '$') {
      if (!escapedBackslash) {
        const display = source[i + 1] === '$';
        if (display) i++;
        inMath = !inMath;
        if (display && inMath) displayOpenEnd = i + 1;
      }
      escapedBackslash = false;
      continue;
    }
    if (c !== '\\') {
      escapedBackslash = false;
      continue;
    }
    const next = source[i + 1];
    if (next === undefined) break;
    let double = false;
    let ambiguous = false;
    if (next === '"' || next === "'" || next === '/' || next === '\n') {
      double = false;
    } else if (next === '\\') {
      // Cặp `\\` = một dấu `\` đã giải mã; số dấu `\` liền nhau lẻ thì `$` sau đó bị thoát.
      if (isAsciiLetter(source[i + 2])) doubled++;
      i++;
      escapedBackslash = !escapedBackslash;
      continue;
    } else if (next === 'u') {
      double = !HEX4_RE.test(source.slice(i + 2, i + 6));
    } else if (next === 'b' || next === 'f') {
      double = isAsciiLetter(source[i + 2]);
    } else if (next === 'r' || next === 't') {
      double = ambiguous = inMath && isAsciiLetter(source[i + 2]);
    } else if (next === 'n') {
      double = ambiguous = inMath && N_COMMAND_RE.test(source.slice(i + 2, i + 20));
    } else {
      double = true;
    }
    if (double) {
      candidates.push({
        seq: commandAt(source, i),
        offset: i,
        line,
        ambiguous,
        afterDisplayOpen: next === 'n' && i === displayOpenEnd,
      });
    }
    // Ký tự đã giải mã cuối cùng là `next` (không phải dấu `\`).
    escapedBackslash = false;
    // Bỏ qua ký tự sau `\` (không xét nó là `$` hay dấu nháy). `\` + xuống dòng: tính dòng.
    if (next === '\n') line++;
    i++;
  }
  const certain = candidates.some((c) => !c.ambiguous);
  const keep: (c: Candidate) => boolean =
    doubled > 0 && !certain
      ? (c) => !c.ambiguous
      : certain && doubled === 0
        ? () => true
        : (c) => !c.afterDisplayOpen;
  const repairs: LatexRepair[] = [];
  let out = '';
  let last = 0;
  for (const c of candidates) {
    if (!keep(c)) continue;
    out += source.slice(last, c.offset) + '\\';
    last = c.offset;
    repairs.push({ seq: c.seq, offset: c.offset, line: c.line });
  }
  if (repairs.length === 0) return { text: source, repairs };
  return { text: out + source.slice(last), repairs };
}
