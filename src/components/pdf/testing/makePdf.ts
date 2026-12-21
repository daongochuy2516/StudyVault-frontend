/*
  Sinh một PDF nhỏ (vài trăm byte mỗi trang) cho test: mỗi trang vài dòng chữ Helvetica, có
  mục lục (outline) trỏ tới từng trang. Chỉ dùng ASCII trong chuỗi PDF cho đơn giản.
*/

export interface FixturePage {
  lines: string[];
  width?: number;
  height?: number;
}

export interface FixtureOutline {
  title: string;
  page: number;
}

function esc(text: string): string {
  return text.replace(/[\\()]/g, (c) => `\\${c}`);
}

export function makePdf(pages: FixturePage[], outline: FixtureOutline[] = []): Uint8Array {
  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length;
  };
  // Đặt trước số hiệu: 1 catalog, 2 pages, 3 font, 4 outlines (nếu có).
  add('');
  add('');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const outlinesId = outline.length > 0 ? add('') : 0;

  const pageIds: number[] = [];
  for (const page of pages) {
    const w = page.width ?? 300;
    const h = page.height ?? 400;
    const content = page.lines
      .map((line, i) => `BT /F1 14 Tf 30 ${h - 40 - i * 20} Td (${esc(line)}) Tj ET`)
      .join('\n');
    const contentId = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    pageIds.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
      ),
    );
  }

  objects[0] = `<< /Type /Catalog /Pages 2 0 R${outlinesId ? ` /Outlines ${outlinesId} 0 R` : ''} >>`;
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  if (outlinesId) {
    const first = objects.length + 1;
    const ids = outline.map((_, i) => first + i);
    outline.forEach((entry, i) => {
      const links = [
        i > 0 ? `/Prev ${ids[i - 1]} 0 R` : '',
        i < outline.length - 1 ? `/Next ${ids[i + 1]} 0 R` : '',
      ].join(' ');
      add(
        `<< /Title (${esc(entry.title)}) /Parent ${outlinesId} 0 R /Dest [${pageIds[entry.page]} 0 R /Fit] ${links} >>`,
      );
    });
    objects[outlinesId - 1] =
      `<< /Type /Outlines /First ${ids[0]} 0 R /Last ${ids[ids.length - 1]} 0 R /Count ${ids.length} >>`;
  }

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
