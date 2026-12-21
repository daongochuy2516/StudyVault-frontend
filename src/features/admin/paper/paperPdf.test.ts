import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  StandardFonts,
  decodePDFRawStream,
} from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  PdfPageRemovalError,
  formatPageList,
  normalizePages,
  parsePageList,
  removePdfPages,
} from './paperPdf';

/** PDF `n` trang, trang i (từ 1) rộng 100 + i điểm để nhận ra trang nào còn lại. */
async function makeFile(n: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= n; i++) doc.addPage([100 + i, 200]);
  const bytes = await doc.save();
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new File([buffer], 'de-thi.pdf', { type: 'application/pdf' });
}

function toFile(bytes: Uint8Array): File {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new File([buffer], 'de-thi.pdf', { type: 'application/pdf' });
}

const hex = (text: string) =>
  Array.from(text, (c) => c.charCodeAt(0).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();

/** Mọi stream (đã giải nén) và số ảnh / từ điển trang trong file: đọc thẳng object, không qua cây trang. */
async function scan(file: File): Promise<{ text: string; images: number; pageDicts: number }> {
  const doc = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()));
  let text = '';
  let images = 0;
  let pageDicts = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream) {
      if (obj.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')) images++;
      else text += String.fromCharCode(...decodePDFRawStream(obj).decode()) + '\n';
    } else if (obj instanceof PDFDict && obj.get(PDFName.of('Type')) === PDFName.of('Page')) {
      pageDicts++;
    }
  }
  return { text: text.toUpperCase(), images, pageDicts };
}

const PNG_1PX = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
);

async function pageWidths(file: File): Promise<number[]> {
  const doc = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()));
  return doc.getPages().map((p) => Math.round(p.getWidth()));
}

describe('danh sách trang', () => {
  it('parsePageList đọc số, khoảng, dấu cách và gạch dài', () => {
    expect(parsePageList('5', 10)).toEqual([5]);
    expect(parsePageList('5, 7-8', 10)).toEqual([5, 7, 8]);
    expect(parsePageList('8 – 9; 2  3', 10)).toEqual([2, 3, 8, 9]);
    expect(parsePageList('3,3,2', 10)).toEqual([2, 3]);
    expect(parsePageList('', 10)).toEqual([]);
  });

  it('parsePageList từ chối chữ, trang 0, ngoài phạm vi, khoảng ngược', () => {
    expect(parsePageList('a', 10)).toBeNull();
    expect(parsePageList('0', 10)).toBeNull();
    expect(parsePageList('11', 10)).toBeNull();
    expect(parsePageList('5-3', 10)).toBeNull();
  });

  it('formatPageList gộp trang liền nhau', () => {
    expect(formatPageList([8, 3, 4, 5])).toBe('3-5, 8');
    expect(formatPageList([2])).toBe('2');
    expect(formatPageList([])).toBe('');
  });

  it('normalizePages bỏ trùng, ngoài phạm vi, không nguyên', () => {
    expect(normalizePages([4, 2, 2, 0, 9, 1.5], 5)).toEqual([2, 4]);
  });
});

describe('removePdfPages (pdf-lib)', () => {
  it('bỏ đúng các trang, giữ thứ tự các trang còn lại và tên file', async () => {
    const file = await makeFile(5);
    const out = await removePdfPages(file, [4, 2]);
    expect(out.name).toBe('de-thi.pdf');
    expect(out.type).toBe('application/pdf');
    expect(await pageWidths(out)).toEqual([101, 103, 105]);
    // File gốc không đổi (luôn cắt từ file gốc nên đổi ý được).
    expect(await pageWidths(file)).toEqual([101, 102, 103, 104, 105]);
  });

  it('không bỏ được hết mọi trang', async () => {
    const file = await makeFile(2);
    await expect(removePdfPages(file, [1, 2])).rejects.toMatchObject({ reason: 'all_pages' });
  });

  it('file không phải PDF → unreadable', async () => {
    const file = new File(['không phải pdf'], 'x.pdf', { type: 'application/pdf' });
    const err = await removePdfPages(file, [1]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PdfPageRemovalError);
    expect((err as PdfPageRemovalError).reason).toBe('unreadable');
  });

  it('nội dung trang đã bỏ không còn trong file (không chỉ gỡ khỏi cây trang)', async () => {
    const src = await PDFDocument.create();
    const font = await src.embedFont(StandardFonts.Helvetica);
    src.addPage().drawText('DE-THI-TRANG-1', { x: 50, y: 700, font, size: 12 });
    const answer = src.addPage();
    answer.drawText('DAP-AN-1B-2D-3A', { x: 50, y: 700, font, size: 12 });
    // Liên kết trên trang 1 trỏ sang trang đáp án: không được kéo trang đó theo.
    const link = src.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [0, 0, 10, 10],
      Dest: [answer.ref, 'Fit'],
    });
    src.getPage(0).node.set(PDFName.of('Annots'), src.context.obj([src.context.register(link)]));
    const original = toFile(await src.save());
    expect((await scan(original)).text).toContain(hex('DAP-AN-1B-2D-3A'));

    const out = await removePdfPages(original, [2]);
    const res = await scan(out);
    expect(res.text).not.toContain(hex('DAP-AN-1B-2D-3A'));
    expect(res.text).toContain(hex('DE-THI-TRANG-1'));
    expect(res.pageDicts).toBe(1);
  });

  it('Resources dùng chung giữa các trang: ảnh chỉ trang đã bỏ dùng không bị chép theo', async () => {
    const src = await PDFDocument.create();
    const [p1, p2] = [src.addPage([200, 200]), src.addPage([200, 200])];
    p1.drawImage(await src.embedPng(PNG_1PX), { x: 0, y: 0, width: 10, height: 10 });
    p2.drawImage(await src.embedPng(PNG_1PX), { x: 0, y: 0, width: 10, height: 10 });
    // Gộp hai từ điển XObject thành một Resources dùng chung cho cả hai trang.
    const shared = src.context.obj({});
    const xobj = src.context.obj({});
    for (const page of [p1, p2]) {
      const own = page.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
      for (const [name, value] of own?.entries() ?? []) xobj.set(name, value);
    }
    shared.set(PDFName.of('XObject'), xobj);
    const ref = src.context.register(shared);
    p1.node.set(PDFName.of('Resources'), ref);
    p2.node.set(PDFName.of('Resources'), ref);
    const original = toFile(await src.save());
    // Mỗi ảnh PNG có kênh alpha = 2 stream ảnh (ảnh + SMask).
    expect((await scan(original)).images).toBe(4);

    const out = await removePdfPages(original, [2]);
    expect((await scan(out)).images).toBe(2);
    // Trang còn lại vẫn vẽ được ảnh của nó.
    const doc = await PDFDocument.load(new Uint8Array(await out.arrayBuffer()));
    const kept = doc.getPage(0).node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    expect(kept?.keys()).toHaveLength(1);
  });
  // Rà soát bảo mật batch E: mọi đường tài nguyên dùng chung phải được tỉa, không lần ra thì từ chối.
  describe('tài nguyên dùng chung (không sót nội dung trang đáp án)', () => {
    type Ctx = PDFDocument['context'];
    const form = (ctx: Ctx, content: string, resources?: unknown) =>
      ctx.register(
        ctx.stream(content, {
          Type: 'XObject',
          Subtype: 'Form',
          BBox: [0, 0, 100, 100],
          ...(resources === undefined ? {} : { Resources: resources }),
        } as never),
      );

    async function build(
      make: (doc: PDFDocument) => { resources: unknown; inherit?: boolean },
      contents: string[],
      contentDict: (i: number) => Record<string, unknown> = () => ({}),
    ): Promise<File> {
      const doc = await PDFDocument.create();
      const ctx = doc.context;
      const { resources, inherit } = make(doc);
      if (inherit) doc.catalog.Pages().set(PDFName.of('Resources'), resources as never);
      contents.forEach((c, i) => {
        const page = doc.addPage([200, 200]);
        if (inherit) page.node.delete(PDFName.of('Resources'));
        else page.node.set(PDFName.of('Resources'), resources as never);
        page.node.set(PDFName.of('Contents'), ctx.register(ctx.stream(c, contentDict(i) as never)));
      });
      return toFile(await doc.save({ useObjectStreams: false }));
    }

    it('form không có Resources riêng trên trang giữ lại: ảnh của trang đáp án không theo', async () => {
      const file = await build(
        (doc) => {
          const ctx = doc.context;
          const xobj = ctx.obj({
            X1: form(ctx, 'BT (CAU-HOI-1) Tj ET', {}),
            X3: form(ctx, 'BT (DAP-AN-BI-MAT) Tj ET', {}),
            X0: form(ctx, 'BT (LOGO) Tj ET'),
          });
          return { resources: ctx.register(ctx.obj({ XObject: xobj })) };
        },
        ['q /X1 Do Q q /X0 Do Q', 'BT (TRANG-2) Tj ET', 'q /X3 Do Q'],
      );
      const res = await scan(await removePdfPages(file, [3]));
      expect(res.text).not.toContain('DAP-AN-BI-MAT');
      expect(res.text).toContain('CAU-HOI-1');
      expect(res.text).toContain('LOGO');
    });

    it('form có Resources riêng là từ điển dùng chung: tỉa đệ quy', async () => {
      const file = await build(
        (doc) => {
          const ctx = doc.context;
          const xobj = ctx.obj({});
          const shared = ctx.register(ctx.obj({ XObject: xobj }));
          xobj.set(PDFName.of('X3'), form(ctx, 'BT (DAP-AN-BI-MAT) Tj ET', {}));
          xobj.set(PDFName.of('H'), form(ctx, 'BT (TIEU-DE) Tj ET', shared));
          return { resources: shared };
        },
        ['q /H Do Q', 'q /X3 Do Q'],
      );
      const res = await scan(await removePdfPages(file, [2]));
      expect(res.text).not.toContain('DAP-AN-BI-MAT');
      expect(res.text).toContain('TIEU-DE');
    });

    it('tiling pattern chỉ trang đáp án dùng không bị chép theo', async () => {
      const file = await build(
        (doc) => {
          const ctx = doc.context;
          const pat = ctx.register(
            ctx.stream('BT (DAP-AN-TRONG-PATTERN) Tj ET', {
              Type: 'Pattern',
              PatternType: 1,
              PaintType: 1,
              TilingType: 1,
              BBox: [0, 0, 100, 100],
              XStep: 100,
              YStep: 100,
              Resources: {},
            } as never),
          );
          return { resources: ctx.register(ctx.obj({ Pattern: ctx.obj({ P3: pat }) })) };
        },
        ['BT (CAU-HOI-1) Tj ET', '/Pattern cs /P3 scn 0 0 100 100 re f'],
      );
      const res = await scan(await removePdfPages(file, [2]));
      expect(res.text).not.toContain('DAP-AN-TRONG-PATTERN');
      expect(res.text).toContain('CAU-HOI-1');
    });

    it('Resources kế thừa từ cây trang: chỉ giữ thứ trang còn lại dùng', async () => {
      const make = (doc: PDFDocument) => {
        const ctx = doc.context;
        const xobj = ctx.obj({
          X1: form(ctx, 'BT (CAU-HOI-1) Tj ET', {}),
          X3: form(ctx, 'BT (DAP-AN-BI-MAT) Tj ET', {}),
        });
        return { resources: ctx.obj({ XObject: xobj }), inherit: true };
      };
      const res = await scan(
        await removePdfPages(await build(make, ['q /X1 Do Q', 'q /X3 Do Q']), [2]),
      );
      expect(res.text).not.toContain('DAP-AN-BI-MAT');
      expect(res.text).toContain('CAU-HOI-1');
    });

    it('stream nội dung của trang giữ lại hỏng → unsafe (không giao file có thể sót đáp án)', async () => {
      const make = (doc: PDFDocument) => {
        const ctx = doc.context;
        const xobj = ctx.obj({
          X1: form(ctx, 'BT (CAU-HOI-1) Tj ET', {}),
          X3: form(ctx, 'BT (DAP-AN-BI-MAT) Tj ET', {}),
        });
        return { resources: ctx.obj({ XObject: xobj }), inherit: true };
      };
      const file = await build(make, ['q /X1 Do Q', 'q /X3 Do Q'], (i) =>
        i === 0 ? { Filter: 'FlateDecode' } : {},
      );
      const err = await removePdfPages(file, [2]).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(PdfPageRemovalError);
      expect((err as PdfPageRemovalError).reason).toBe('unsafe');
    });
  });
});
