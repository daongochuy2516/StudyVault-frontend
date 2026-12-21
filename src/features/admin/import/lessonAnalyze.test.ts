import { describe, expect, it } from 'vitest';
import { analyzeLessonBatches, detectFormat, stripBatchTail } from './lessonAnalyze';

const F4 = '````';
const FM = [
  '---',
  'format: studyvault.lesson',
  'version: 1',
  'title: Bài đổi hệ',
  'tags: [tin-hoc]',
  '---',
].join('\n');

const batch = (
  body: string,
  frontMatter = FM,
  status = "Còn tiếp — trả lời 'tiếp' để lấy lô sau",
) =>
  `Đây là lô:\n${F4}markdown\n${frontMatter}\n\n${body}\n${F4}\n\nẢnh cần tải lên:\n- so-do.png: hình 1\n\n${status}`;

const b = (id: string, text: string, seq = 1) => ({ id, text, seq });

describe('detectFormat', () => {
  it('khối ```json là quiz; khối markdown / front matter SVLF là bài học', () => {
    expect(detectFormat('```json\n{"format":"studyvault.quiz"}\n```')).toBe('svqf');
    expect(detectFormat(batch('## A'))).toBe('svlf');
    expect(detectFormat(`${FM}\n\n## A`)).toBe('svlf');
    expect(detectFormat('chữ bất kỳ')).toBe('svqf');
  });
});

describe('analyzeLessonBatches', () => {
  it('một lô: đọc front matter + thân bài, bỏ chữ ngoài khối', () => {
    const a = analyzeLessonBatches([b('b1', batch('## Câu 1\n\nNội dung.'))]);
    expect(a.errors).toEqual([]);
    expect(a.doc?.frontMatter.title).toBe('Bài đổi hệ');
    expect(a.doc?.body).toBe('## Câu 1\n\nNội dung.');
    expect(a.batches[0]).toMatchObject({ blocks: 1, frontMatterDiffers: false, empty: false });
  });

  it('nhiều lô: front matter lô 1, thân bài nối theo thứ tự cách một dòng trống', () => {
    const a = analyzeLessonBatches([
      b('b1', batch('## Câu 1\n\nMột.')),
      b('b2', batch('## Câu 2\n\nHai.', FM, 'HẾT'), 2),
    ]);
    expect(a.doc?.body).toBe('## Câu 1\n\nMột.\n\n## Câu 2\n\nHai.');
    expect(a.result.toc.map((e) => e.text)).toEqual(['Câu 1', 'Câu 2']);
    expect(a.frontMatterMismatch).toEqual([]);
  });

  it('front matter lô sau khác lô 1: bỏ qua, cảnh báo', () => {
    const other = FM.replace('Bài đổi hệ', 'Tên khác');
    const a = analyzeLessonBatches([b('b1', batch('## A')), b('b2', batch('## B', other), 2)]);
    expect(a.doc?.frontMatter.title).toBe('Bài đổi hệ');
    expect(a.frontMatterMismatch).toEqual([1]);
    expect(a.batches[1]?.frontMatterDiffers).toBe(true);
  });

  it('lô sau không có front matter vẫn nối được (khối chỉ có thân bài)', () => {
    const a = analyzeLessonBatches([
      b('b1', batch('## A')),
      b('b2', `${F4}markdown\n## B\n\nTiếp.\n${F4}`, 2),
    ]);
    expect(a.doc?.body).toBe('## A\n\n## B\n\nTiếp.');
  });

  it('lô sau không chép front matter, thân bài mở đầu bằng vạch ---: giữ nguyên, không nuốt', () => {
    const a = analyzeLessonBatches([
      b('b1', batch('## A')),
      b('b2', `${F4}markdown\n---\n\nĐoạn sau vạch.\n\n---\n\n## B\n${F4}`, 2),
    ]);
    expect(a.doc?.body).toBe('## A\n\n---\n\nĐoạn sau vạch.\n\n---\n\n## B');
    expect(a.frontMatterMismatch).toEqual([]);
  });

  it('không có khối ```markdown: bỏ danh sách ảnh và dòng trạng thái lô ở cuối', () => {
    const a = analyzeLessonBatches([
      b(
        'b1',
        `${FM}\n\n## A\n\nMột.\n\nẢnh cần tải lên:\n- so-do.png: hình 1\n\nCòn tiếp — trả lời 'tiếp' để lấy lô sau`,
      ),
      b('b2', `${FM}\n\n## B\n\n- ý một\n- ý hai\n\nHẾT`, 2),
    ]);
    expect(a.doc?.body).toBe('## A\n\nMột.\n\n## B\n\n- ý một\n- ý hai');
  });

  it('stripBatchTail chỉ bỏ đuôi đúng dạng', () => {
    expect(stripBatchTail('## A\n\n- ý một\n- ý hai')).toBe('## A\n\n- ý một\n- ý hai');
    expect(stripBatchTail('## A\n\n**HẾT**\n')).toBe('## A');
    expect(stripBatchTail('## A\nẢnh cần tải lên:\n- x.png: trang 2')).toBe('## A');
  });

  it('khối code ``` bên trong khối ````markdown không làm đứt bài', () => {
    const a = analyzeLessonBatches([
      b('b1', batch('## A\n\n```python\nprint(1)\n```\n\nSau code.')),
    ]);
    expect(a.doc?.body).toContain('Sau code.');
  });

  it('thiếu front matter: lỗi E_FRONT_MATTER, không có doc', () => {
    const a = analyzeLessonBatches([b('b1', `${F4}markdown\n## A\n${F4}`)]);
    expect(a.doc).toBeNull();
    expect(a.errors.map((e) => e.code)).toEqual(['E_FRONT_MATTER']);
  });

  it('ảnh thiếu so với asset của không gian; không truyền asset thì không kiểm', () => {
    const body = '## A\n\n![](asset:so-do.png) ![](asset:co-roi.webp)';
    expect(analyzeLessonBatches([b('b1', batch(body))]).missingAssets).toEqual([]);
    const a = analyzeLessonBatches([b('b1', batch(body))], { assets: ['co-roi.webp'] });
    expect(a.missingAssets).toEqual(['so-do.png']);
    expect(a.warnings.some((w) => w.code === 'W_MISSING_ASSET')).toBe(true);
  });

  it('đổi số dòng của lỗi về lô + dòng trong khối của lô', () => {
    const a = analyzeLessonBatches([
      b('b1', batch('## A\n\nMột.')),
      b('b2', batch('## B\n\n# H1 sai chỗ', FM, 'HẾT'), 2),
    ]);
    const h1 = a.warnings.find((w) => w.code === 'W_H1');
    expect(h1?.line).not.toBeNull();
    // Trong khối của lô 2: 6 dòng front matter + 1 dòng trống, thân bài bắt đầu ở dòng 8.
    expect(a.locate(h1!.line!)).toEqual({ batch: 1, line: 10 });
    expect(a.locate(4)).toEqual({ batch: 0, line: 4 });
  });

  it('lô trống được đánh dấu', () => {
    const a = analyzeLessonBatches([b('b1', batch('## A')), b('b2', `${F4}markdown\n\n${F4}`, 2)]);
    expect(a.batches[1]?.empty).toBe(true);
    expect(a.doc?.body).toBe('## A');
  });
});
