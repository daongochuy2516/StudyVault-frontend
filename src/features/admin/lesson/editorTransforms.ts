// Biến đổi văn bản của thanh công cụ trình soạn bài học (P4-04). Hàm thuần: nhận giá trị + vùng
// chọn, trả một lần sửa (thay đoạn [from, to) bằng `insert`, rồi chọn [selStart, selEnd)). Trình
// soạn áp lần sửa bằng execCommand('insertText') để Ctrl Z hoàn tác được.

export interface TextSelection {
  start: number;
  end: number;
}

export interface TextEdit {
  from: number;
  to: number;
  insert: string;
  /** Vùng chọn sau khi sửa (vị trí trong văn bản mới). */
  selStart: number;
  selEnd: number;
}

export type ToolbarAction = 'bold' | 'italic' | 'heading' | 'formula' | 'code' | 'callout';

export interface Placeholders {
  bold: string;
  italic: string;
  heading: string;
  formula: string;
  code: string;
  callout: string;
}

/** Áp một lần sửa lên chuỗi (dùng khi trình duyệt không có execCommand, và trong test). */
export function applyEdit(value: string, edit: TextEdit): string {
  return value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
}

function clampSel(value: string, sel: TextSelection): TextSelection {
  const start = Math.max(0, Math.min(sel.start, value.length));
  const end = Math.max(start, Math.min(sel.end, value.length));
  return { start, end };
}

/** Đầu dòng chứa vị trí `offset`. */
export function lineStart(value: string, offset: number): number {
  return value.lastIndexOf('\n', offset - 1) + 1;
}

/** Cuối dòng (vị trí của '\n' hoặc độ dài chuỗi) chứa vị trí `offset`. */
export function lineEnd(value: string, offset: number): number {
  const i = value.indexOf('\n', offset);
  return i === -1 ? value.length : i;
}

/** Vị trí đầu dòng thứ `line` (đếm từ 0); quá số dòng thì trả cuối chuỗi. */
export function offsetOfLine(value: string, line: number): number {
  let offset = 0;
  for (let i = 0; i < line; i++) {
    const next = value.indexOf('\n', offset);
    if (next === -1) return value.length;
    offset = next + 1;
  }
  return offset;
}

/** Chỉ số dòng (từ 0) của vị trí `offset`. */
export function lineIndexAt(value: string, offset: number): number {
  let n = 0;
  for (let i = value.indexOf('\n'); i !== -1 && i < offset; i = value.indexOf('\n', i + 1)) n++;
  return n;
}

/**
 * Bọc vùng chọn bằng `marker` (đậm `**`, nghiêng `*`, code `` ` ``, công thức `$`). Chưa chọn gì thì
 * chèn chữ mẫu và chọn chữ mẫu. Vùng chọn đã được bọc đúng marker thì gỡ ra (bấm lần hai = tắt).
 * Khoảng trắng ở hai mép vùng chọn để ngoài marker (`** chữ**` không phải chữ đậm).
 */
export function wrapInline(
  value: string,
  selection: TextSelection,
  marker: string,
  placeholder: string,
): TextEdit {
  const sel = clampSel(value, selection);
  const m = marker.length;
  const before = value.slice(Math.max(0, sel.start - m), sel.start);
  const after = value.slice(sel.end, sel.end + m);
  // Đã bọc ngay bên ngoài vùng chọn: gỡ.
  if (before === marker && after === marker && !isLongerRun(value, sel, marker)) {
    const inner = value.slice(sel.start, sel.end);
    return {
      from: sel.start - m,
      to: sel.end + m,
      insert: inner,
      selStart: sel.start - m,
      selEnd: sel.end - m,
    };
  }
  const selected = value.slice(sel.start, sel.end);
  // Vùng chọn gồm cả marker (chọn nguyên `**chữ**`): gỡ.
  if (
    selected.length >= 2 * m + 1 &&
    selected.startsWith(marker) &&
    selected.endsWith(marker) &&
    !selected.startsWith(marker + marker[0])
  ) {
    const inner = selected.slice(m, -m);
    return {
      from: sel.start,
      to: sel.end,
      insert: inner,
      selStart: sel.start,
      selEnd: sel.start + inner.length,
    };
  }
  if (selected.trim() === '') {
    const insert = `${marker}${placeholder}${marker}`;
    return {
      from: sel.start,
      to: sel.end,
      insert,
      selStart: sel.start + m,
      selEnd: sel.start + m + placeholder.length,
    };
  }
  const lead = selected.length - selected.trimStart().length;
  const trail = selected.length - selected.trimEnd().length;
  const core = selected.slice(lead, selected.length - trail);
  const insert = `${selected.slice(0, lead)}${marker}${core}${marker}${selected.slice(
    selected.length - trail,
  )}`;
  const coreStart = sel.start + lead + m;
  return {
    from: sel.start,
    to: sel.end,
    insert,
    selStart: coreStart,
    selEnd: coreStart + core.length,
  };
}

/** `*` bên ngoài thực ra là một phần của `**`: không coi là đã nghiêng. */
function isLongerRun(value: string, sel: TextSelection, marker: string): boolean {
  if (marker !== '*' && marker !== '_') return false;
  const ch = marker;
  return value[sel.start - 2] === ch || value[sel.end + 1] === ch;
}

const HEADING_RE = /^(#{1,6})[ \t]+/;

/**
 * Đổi cấp heading của dòng chứa con trỏ: thường → `##` → `###` → thường. Bài học dùng `##` cho mục
 * chính và `###` cho mục con (mục lục chỉ lấy hai cấp này, 07 §2.2); `#` là tiêu đề (front matter).
 * Dòng trống thì chèn `## ` + chữ mẫu.
 */
export function toggleHeading(
  value: string,
  selection: TextSelection,
  placeholder: string,
): TextEdit {
  const sel = clampSel(value, selection);
  const start = lineStart(value, sel.start);
  const end = lineEnd(value, sel.start);
  const line = value.slice(start, end);
  const m = HEADING_RE.exec(line);
  const text = m ? line.slice(m[0].length) : line;
  const level = m ? (m[1] ?? '').length : 0;
  const nextPrefix = level === 0 || level === 1 ? '## ' : level === 2 ? '### ' : '';
  if (text.trim() === '') {
    const insert = `${nextPrefix || '## '}${placeholder}`;
    const p = (nextPrefix || '## ').length;
    return {
      from: start,
      to: end,
      insert,
      selStart: start + p,
      selEnd: start + p + placeholder.length,
    };
  }
  const insert = `${nextPrefix}${text}`;
  const shift = nextPrefix.length - (m ? m[0].length : 0);
  const selStart = Math.max(start + nextPrefix.length, sel.start + shift);
  const selEnd = Math.max(selStart, Math.min(start + insert.length, sel.end + shift));
  return { from: start, to: end, insert, selStart, selEnd };
}

/**
 * Chèn một khối (code, công thức, callout) trên các dòng riêng, cách đoạn trước / sau một dòng trống
 * (Markdown cần dòng trống để không dính vào đoạn văn). `select` = [đầu, cuối) trong `block` sẽ được chọn.
 */
function insertBlock(
  value: string,
  sel: TextSelection,
  block: string,
  select: [number, number],
): TextEdit {
  const head = value.slice(0, sel.start);
  const tail = value.slice(sel.end);
  let prefix = '';
  if (head !== '' && !head.endsWith('\n\n')) prefix = head.endsWith('\n') ? '\n' : '\n\n';
  let suffix = '';
  if (tail === '') suffix = '\n';
  else if (!tail.startsWith('\n\n')) suffix = tail.startsWith('\n') ? '\n' : '\n\n';
  const insert = `${prefix}${block}${suffix}`;
  const base = sel.start + prefix.length;
  return {
    from: sel.start,
    to: sel.end,
    insert,
    selStart: base + select[0],
    selEnd: base + select[1],
  };
}

/** Code: chọn trong một dòng → `` `code` ``; nhiều dòng hoặc chưa chọn → khối ```text. */
export function insertCode(value: string, selection: TextSelection, placeholder: string): TextEdit {
  const sel = clampSel(value, selection);
  const selected = value.slice(sel.start, sel.end);
  if (selected.trim() !== '' && !selected.includes('\n')) {
    return wrapInline(value, sel, '`', placeholder);
  }
  const body = selected.trim() === '' ? placeholder : selected.replace(/^\n+|\n+$/g, '');
  const open = '```text\n';
  const block = `${open}${body}\n\`\`\``;
  return insertBlock(value, sel, block, [open.length, open.length + body.length]);
}

/** Công thức: chọn trong một dòng → `$…$`; nhiều dòng hoặc chưa chọn → khối `$$`. */
export function insertFormula(
  value: string,
  selection: TextSelection,
  placeholder: string,
): TextEdit {
  const sel = clampSel(value, selection);
  const selected = value.slice(sel.start, sel.end);
  if (selected.trim() !== '' && !selected.includes('\n')) {
    return wrapInline(value, sel, '$', placeholder);
  }
  const body = selected.trim() === '' ? placeholder : selected.replace(/^\n+|\n+$/g, '');
  const block = `$$\n${body}\n$$`;
  return insertBlock(value, sel, block, [3, 3 + body.length]);
}

/** Callout GFM `> [!NOTE]` (07 §2.3), mỗi dòng của vùng chọn thành một dòng trích dẫn. */
export function insertCallout(
  value: string,
  selection: TextSelection,
  placeholder: string,
): TextEdit {
  const sel = clampSel(value, selection);
  const selected = value.slice(sel.start, sel.end).replace(/^\n+|\n+$/g, '');
  const body = selected.trim() === '' ? placeholder : selected;
  const head = '> [!NOTE]\n> ';
  const quoted = body
    .split('\n')
    .map((l, i) => (i === 0 ? l : l === '' ? '>' : `> ${l}`))
    .join('\n');
  const block = `${head}${quoted}`;
  return insertBlock(value, sel, block, [head.length, block.length]);
}

/** Chèn ảnh `![alt](asset:<tên>)` thay cho vùng chọn (vùng chọn thành chữ thay thế nếu một dòng). */
export function insertImage(value: string, selection: TextSelection, name: string): TextEdit {
  const sel = clampSel(value, selection);
  const selected = value.slice(sel.start, sel.end);
  const alt = selected.includes('\n') ? '' : selected.replace(/[[\]]/g, '');
  const insert = `![${alt}](asset:${name})`;
  const end = sel.start + insert.length;
  return { from: sel.start, to: sel.end, insert, selStart: end, selEnd: end };
}

/** Lần sửa của một nút trên thanh công cụ. */
export function toolbarEdit(
  action: ToolbarAction,
  value: string,
  selection: TextSelection,
  ph: Placeholders,
): TextEdit {
  switch (action) {
    case 'bold':
      return wrapInline(value, selection, '**', ph.bold);
    case 'italic':
      return wrapInline(value, selection, '*', ph.italic);
    case 'heading':
      return toggleHeading(value, selection, ph.heading);
    case 'formula':
      return insertFormula(value, selection, ph.formula);
    case 'code':
      return insertCode(value, selection, ph.code);
    case 'callout':
      return insertCallout(value, selection, ph.callout);
  }
}

/** Xoá lần xuất hiện đầu tiên của `snippet` (ảnh chèn sẵn mà upload lỗi). null = không thấy. */
export function removeSnippet(value: string, snippet: string): TextEdit | null {
  const at = value.indexOf(snippet);
  if (at === -1) return null;
  return { from: at, to: at + snippet.length, insert: '', selStart: at, selEnd: at };
}
