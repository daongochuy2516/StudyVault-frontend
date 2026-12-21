import { describe, expect, it } from 'vitest';
import { collapseSpace, createAnchorIndex, normalizeSpace, type TextSection } from './anchoring';

/** Ghép các mục "Heading\nthân" thành chữ của bài + bảng mục (như headingSections dựng từ DOM). */
function article(parts: { slug: string | null; text: string }[]) {
  let text = '';
  const sections: TextSection[] = [];
  for (const p of parts) {
    const start = text.length;
    text += p.text;
    sections.push({ slug: p.slug, start, end: text.length });
  }
  return { text, sections };
}

function slice(text: string, span: { start: number; end: number } | null) {
  return span ? text.slice(span.start, span.end) : null;
}

describe('collapseSpace', () => {
  it('gộp chuỗi khoảng trắng / xuống dòng thành một dấu cách, giữ ánh xạ về chuỗi gốc', () => {
    const c = collapseSpace('a  b\n\n c');
    expect(c.text).toBe('a b c');
    expect(c.map).toEqual([0, 1, 3, 4, 7]);
    expect(normalizeSpace(' x \t y ')).toBe(' x y ');
  });
});

describe('createAnchorIndex', () => {
  const base = article([
    { slug: null, text: 'Mở đầu bài học.\n' },
    {
      slug: 'cau-1',
      text: 'Câu 1\nTriết học là hệ thống tri thức lý luận chung nhất về thế giới.\n',
    },
    { slug: 'cau-2', text: 'Câu 2\nVật chất có trước, ý thức có sau. Triết học Mác.\n' },
  ]);

  it('describe: đoạn trích + ngữ cảnh + heading + vị trí trong mục; neo lại đúng chỗ', () => {
    const idx = createAnchorIndex(base.text, base.sections);
    const start = base.text.indexOf('hệ thống tri thức');
    const anchor = idx.describe(start, start + 'hệ thống tri thức'.length);
    expect(anchor).toMatchObject({ quote: 'hệ thống tri thức', heading: 'cau-1' });
    if (anchor === null || anchor === 'tooLong') throw new Error('no anchor');
    expect(anchor.prefix?.endsWith('Triết học là ')).toBe(true);
    expect(anchor.suffix?.startsWith(' lý luận')).toBe(true);
    expect(anchor.offset).toBeGreaterThan(0);
    expect(slice(base.text, idx.locate(anchor))).toBe('hệ thống tri thức');
  });

  it('describe: bỏ khoảng trắng hai đầu; chỉ khoảng trắng → null; trước heading đầu → không có heading', () => {
    const idx = createAnchorIndex(base.text, base.sections);
    const s = base.text.indexOf('bài học') - 1;
    const anchor = idx.describe(s, s + ' bài học'.length);
    expect(anchor).toMatchObject({ quote: 'bài học' });
    expect(anchor).not.toHaveProperty('heading');
    const nl = base.text.indexOf('\n');
    expect(idx.describe(nl, nl + 1)).toBeNull();
  });

  it('describe: đoạn trích quá 1000 ký tự → tooLong', () => {
    const long = article([{ slug: 'a', text: 'x'.repeat(1500) }]);
    expect(createAnchorIndex(long.text, long.sections).describe(0, 1200)).toBe('tooLong');
  });

  it('sửa chữ xung quanh và đổi cách xuống dòng: đoạn trích vẫn khớp', () => {
    const idx = createAnchorIndex(base.text, base.sections);
    const start = base.text.indexOf('Vật chất có trước');
    const anchor = idx.describe(start, start + 'Vật chất có trước, ý thức có sau'.length);
    if (anchor === null || anchor === 'tooLong') throw new Error('no anchor');

    const edited = article([
      { slug: null, text: 'Lời nói đầu mới, dài hơn hẳn trước đây.\n' },
      { slug: 'cau-1', text: 'Câu 1\nNội dung câu 1 đã viết lại.\n' },
      {
        slug: 'cau-2',
        text: 'Câu 2\nTheo chủ nghĩa duy vật,\nVật chất có trước,\n  ý thức có sau. Thêm câu.\n',
      },
    ]);
    const span = createAnchorIndex(edited.text, edited.sections).locate(anchor);
    expect(normalizeSpace(slice(edited.text, span) ?? '')).toBe('Vật chất có trước, ý thức có sau');
  });

  it('đoạn trích lặp lại: chọn theo chữ trước / sau (không phải chỗ đầu tiên)', () => {
    const doc = article([
      {
        slug: 'vi-du',
        text: 'Ví dụ thứ nhất: con mèo đen. Ví dụ thứ hai: con mèo đen nằm ngủ. Hết.\n',
      },
    ]);
    const idx = createAnchorIndex(doc.text, doc.sections);
    const second = doc.text.lastIndexOf('con mèo đen');
    const anchor = idx.describe(second, second + 'con mèo đen'.length);
    if (anchor === null || anchor === 'tooLong') throw new Error('no anchor');
    expect(idx.locate(anchor)?.start).toBe(second);

    // Thêm một lần lặp nữa ở đầu bài: ngữ cảnh vẫn chỉ đúng lần thứ hai cũ.
    const edited = article([
      {
        slug: 'vi-du',
        text: 'Mở: con mèo đen. Ví dụ thứ nhất: con mèo đen. Ví dụ thứ hai: con mèo đen nằm ngủ. Hết.\n',
      },
    ]);
    const span = createAnchorIndex(edited.text, edited.sections).locate(anchor);
    expect(span?.start).toBe(edited.text.lastIndexOf('con mèo đen'));
  });

  it('cùng đoạn trích ở hai mục: ưu tiên mục của heading đã lưu', () => {
    const doc = article([
      { slug: 'a', text: 'A\nGhi nhớ định nghĩa.\n' },
      { slug: 'b', text: 'B\nGhi nhớ định nghĩa.\n' },
    ]);
    const idx = createAnchorIndex(doc.text, doc.sections);
    expect(idx.locate({ quote: 'Ghi nhớ định nghĩa.', heading: 'b' })?.start).toBe(
      doc.text.lastIndexOf('Ghi nhớ'),
    );
    expect(idx.locate({ quote: 'Ghi nhớ định nghĩa.', heading: 'a' })?.start).toBe(
      doc.text.indexOf('Ghi nhớ'),
    );
  });

  it('heading đã đổi tên / mất: tìm ở cả bài', () => {
    const idx = createAnchorIndex(base.text, base.sections);
    const span = idx.locate({ quote: 'Triết học Mác', heading: 'khong-con' });
    expect(slice(base.text, span)).toBe('Triết học Mác');
  });

  it('đoạn dài sửa ở giữa: đầu và cuối còn nguyên thì vẫn neo được', () => {
    const quote =
      'Phép biện chứng duy vật nghiên cứu những quy luật phổ biến nhất của sự vận động và phát triển của tự nhiên';
    const anchor = { quote, heading: 'p' };
    const edited = article([
      {
        slug: 'p',
        text: `P\n${quote.replace('những quy luật phổ biến nhất', 'các quy luật chung')}. Hết.\n`,
      },
    ]);
    const span = createAnchorIndex(edited.text, edited.sections).locate(anchor);
    const found = slice(edited.text, span) ?? '';
    expect(found.startsWith('Phép biện chứng')).toBe(true);
    expect(found.endsWith('của tự nhiên')).toBe(true);
  });

  it('không còn đoạn nào khớp → null (mồ côi)', () => {
    const idx = createAnchorIndex(base.text, base.sections);
    expect(idx.locate({ quote: 'nội dung đã bị xoá hẳn khỏi bài', heading: 'cau-1' })).toBeNull();
    expect(idx.locate({ quote: '   ' })).toBeNull();
    expect(idx.locate({})).toBeNull();
  });

  it('sectionAt: mục chứa vị trí', () => {
    const idx = createAnchorIndex(base.text, base.sections);
    expect(idx.sectionAt(0)?.slug).toBeNull();
    expect(idx.sectionAt(base.text.indexOf('Vật chất'))?.slug).toBe('cau-2');
  });
});
