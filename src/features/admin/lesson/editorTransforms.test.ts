import { describe, expect, it } from 'vitest';
import {
  applyEdit,
  insertCallout,
  insertCode,
  insertFormula,
  insertImage,
  lineIndexAt,
  offsetOfLine,
  removeSnippet,
  toggleHeading,
  toolbarEdit,
  wrapInline,
  type TextEdit,
} from './editorTransforms';

const PH = {
  bold: 'đậm',
  italic: 'nghiêng',
  heading: 'Tên mục',
  formula: 'x^2',
  code: 'code',
  callout: 'Ghi chú',
};

/** Áp lần sửa, trả văn bản mới + phần đang được chọn. */
function run(value: string, edit: TextEdit) {
  const next = applyEdit(value, edit);
  return { next, selected: next.slice(edit.selStart, edit.selEnd) };
}

describe('wrapInline (đậm, nghiêng)', () => {
  it('bọc vùng chọn và giữ vùng chọn trên chữ', () => {
    const v = 'Một hai ba';
    const r = run(v, wrapInline(v, { start: 4, end: 7 }, '**', PH.bold));
    expect(r.next).toBe('Một **hai** ba');
    expect(r.selected).toBe('hai');
  });

  it('chưa chọn gì: chèn chữ mẫu và chọn chữ mẫu', () => {
    const v = 'A ';
    const r = run(v, wrapInline(v, { start: 2, end: 2 }, '**', PH.bold));
    expect(r.next).toBe('A **đậm**');
    expect(r.selected).toBe('đậm');
  });

  it('khoảng trắng ở mép vùng chọn để ngoài marker', () => {
    const v = 'x hai y';
    const r = run(v, wrapInline(v, { start: 1, end: 6 }, '**', PH.bold));
    expect(r.next).toBe('x **hai** y');
  });

  it('bấm lần hai gỡ marker (vùng chọn bên trong hoặc gồm cả marker)', () => {
    const v = 'Một **hai** ba';
    expect(run(v, wrapInline(v, { start: 6, end: 9 }, '**', PH.bold)).next).toBe('Một hai ba');
    const whole = run(v, wrapInline(v, { start: 4, end: 11 }, '**', PH.bold));
    expect(whole.next).toBe('Một hai ba');
    expect(whole.selected).toBe('hai');
  });

  it('nghiêng trong chữ đậm không gỡ nhầm dấu ** thành *', () => {
    const v = '**hai**';
    const r = run(v, wrapInline(v, { start: 2, end: 5 }, '*', PH.italic));
    expect(r.next).toBe('***hai***');
  });
});

describe('toggleHeading', () => {
  it('dòng thường → ## → ### → thường', () => {
    let v = 'Mở đầu\nĐổi hệ cơ số\nKết';
    const sel = { start: 9, end: 9 };
    v = applyEdit(v, toggleHeading(v, sel, PH.heading));
    expect(v).toBe('Mở đầu\n## Đổi hệ cơ số\nKết');
    v = applyEdit(v, toggleHeading(v, { start: 12, end: 12 }, PH.heading));
    expect(v).toBe('Mở đầu\n### Đổi hệ cơ số\nKết');
    v = applyEdit(v, toggleHeading(v, { start: 12, end: 12 }, PH.heading));
    expect(v).toBe('Mở đầu\nĐổi hệ cơ số\nKết');
  });

  it('heading cấp 1 thành ## (cấp 1 là tiêu đề bài)', () => {
    expect(applyEdit('# A', toggleHeading('# A', { start: 3, end: 3 }, PH.heading))).toBe('## A');
  });

  it('dòng trống: chèn ## + chữ mẫu đang chọn', () => {
    const r = run('', toggleHeading('', { start: 0, end: 0 }, PH.heading));
    expect(r.next).toBe('## Tên mục');
    expect(r.selected).toBe('Tên mục');
  });
});

describe('khối: code, công thức, callout', () => {
  it('code trong một dòng là code inline', () => {
    const v = 'gọi print';
    expect(run(v, insertCode(v, { start: 4, end: 9 }, PH.code)).next).toBe('gọi `print`');
  });

  it('code nhiều dòng / chưa chọn: khối ```text trên dòng riêng, cách đoạn trước một dòng trống', () => {
    const v = 'Đoạn văn';
    const r = run(v, insertCode(v, { start: 8, end: 8 }, PH.code));
    expect(r.next).toBe('Đoạn văn\n\n```text\ncode\n```\n');
    expect(r.selected).toBe('code');
    const multi = 'a\nx = 1\ny = 2\nb';
    const m = run(multi, insertCode(multi, { start: 2, end: 13 }, PH.code));
    expect(m.next).toBe('a\n\n```text\nx = 1\ny = 2\n```\n\nb');
  });

  it('công thức: $…$ trong dòng, khối $$ khi chưa chọn', () => {
    const v = 'a^2';
    expect(run(v, insertFormula(v, { start: 0, end: 3 }, PH.formula)).next).toBe('$a^2$');
    const r = run('', insertFormula('', { start: 0, end: 0 }, PH.formula));
    expect(r.next).toBe('$$\nx^2\n$$\n');
    expect(r.selected).toBe('x^2');
  });

  it('callout GFM, mỗi dòng của vùng chọn là một dòng trích dẫn', () => {
    const v = 'Dòng 1\nDòng 2';
    const r = run(v, insertCallout(v, { start: 0, end: v.length }, PH.callout));
    expect(r.next).toBe('> [!NOTE]\n> Dòng 1\n> Dòng 2\n');
    const empty = run('', insertCallout('', { start: 0, end: 0 }, PH.callout));
    expect(empty.selected).toBe('Ghi chú');
  });

  it('toolbarEdit điều phối đúng hành động', () => {
    const v = 'chữ';
    expect(applyEdit(v, toolbarEdit('italic', v, { start: 0, end: 3 }, PH))).toBe('*chữ*');
    expect(applyEdit(v, toolbarEdit('bold', v, { start: 0, end: 3 }, PH))).toBe('**chữ**');
  });
});

describe('ảnh và tiện ích dòng', () => {
  it('chèn ![](asset:tên), chữ đang chọn thành chữ thay thế, con trỏ ra sau', () => {
    const v = 'Xem hình: ';
    const e = insertImage(v, { start: 10, end: 10 }, 'so-do.webp');
    expect(applyEdit(v, e)).toBe('Xem hình: ![](asset:so-do.webp)');
    expect(e.selStart).toBe(e.selEnd);
    const alt = insertImage('Sơ đồ [1]', { start: 0, end: 9 }, 'a.webp');
    expect(applyEdit('Sơ đồ [1]', alt)).toBe('![Sơ đồ 1](asset:a.webp)');
  });

  it('removeSnippet gỡ ảnh upload lỗi; không thấy thì null', () => {
    const v = 'a ![](asset:x.webp) b';
    const e = removeSnippet(v, '![](asset:x.webp)');
    expect(e && applyEdit(v, e)).toBe('a  b');
    expect(removeSnippet(v, '![](asset:y.webp)')).toBeNull();
  });

  it('offsetOfLine / lineIndexAt', () => {
    const v = 'a\nbb\nccc';
    expect(offsetOfLine(v, 0)).toBe(0);
    expect(offsetOfLine(v, 2)).toBe(5);
    expect(offsetOfLine(v, 9)).toBe(v.length);
    expect(lineIndexAt(v, 6)).toBe(2);
    expect(lineIndexAt(v, 0)).toBe(0);
  });
});
