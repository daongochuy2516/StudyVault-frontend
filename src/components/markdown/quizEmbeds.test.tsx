import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import { encodeBase64Url } from '../../formats/quizBlocks';
import { computeToc } from '../../formats/svlf';
import { Markdown, preloadMarkdownChunks } from '../Markdown';
import { embedFromRaw, preprocessQuizEmbeds, QUIZ_EMBED_PATTERNS } from './quizEmbeds';

// P6-16: khối :::quiz → <sv-quiz> → QuizEmbed. Preprocess (code fence không đụng, callout lồng
// nhau), nonce, sanitize thuộc tính data-*, XSS qua JSON inline, id heading vẫn khớp mục lục.

const N = 'abc123';

beforeAll(async () => {
  await preloadMarkdownChunks();
  // Chunk lười của QuizEmbed: tải trước để lần render đầu không chờ lâu.
  await import('../../features/lesson/QuizEmbed');
});

// act bất đồng bộ: QuizEmbed là React.lazy, chỉ dựng lại sau khi promise của nó xong trong act.
async function renderLesson(source: string, headingIds = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let container!: HTMLElement;
  await act(async () => {
    container = render(
      <QueryClientProvider client={client}>
        <Suspense fallback={<p>đang tải</p>}>
          <Markdown headingIds={headingIds}>{source}</Markdown>
        </Suspense>
      </QueryClientProvider>,
    ).container;
  });
  return container;
}

const QUESTION = {
  stem: '2 + 2 = ?',
  options: ['3', '4'],
  answer: 'B',
  explanation: 'Bốn.',
};

describe('preprocessQuizEmbeds', () => {
  it('không có khối → trả nguyên chuỗi', () => {
    const s = '## A\n\nchữ';
    expect(preprocessQuizEmbeds(s, N)).toBe(s);
  });

  it('dạng tham chiếu → khối HTML riêng (dòng trống trước / sau)', () => {
    const out = preprocessQuizEmbeds('Đoạn\n:::quiz item="QA" ref="p1/2, p1/3"\nSau', N);
    expect(out).toBe(
      [
        'Đoạn',
        '',
        `<sv-quiz data-sv="${N}" data-item="qa" data-ref="p1/2,p1/3">`,
        '</sv-quiz>',
        '',
        'Sau',
      ].join('\n'),
    );
  });

  it('dạng inline → data-inline base64url, không còn JSON thô', () => {
    const json = JSON.stringify(QUESTION);
    const out = preprocessQuizEmbeds(`:::quiz\n${json}\n:::`, N);
    expect(out).toContain(`data-inline="${encodeBase64Url(json)}"`);
    expect(out).not.toContain('"answer"');
  });

  it('code fence không bị đụng tới', () => {
    const src = ['```md', ':::quiz item="qa" ref="p1/1"', '```'].join('\n');
    expect(preprocessQuizEmbeds(src, N)).toBe(src);
  });

  it('callout lồng nhau: giữ tiền tố trích dẫn trên mọi dòng thay thế', () => {
    const src = ['> [!TIP]', '> > :::quiz item="qa" ref="p1/1"', '> > Sau'].join('\n');
    expect(preprocessQuizEmbeds(src, N).split('\n')).toEqual([
      '> [!TIP]',
      '> >',
      `> > <sv-quiz data-sv="${N}" data-item="qa" data-ref="p1/1">`,
      '> > </sv-quiz>',
      '> >',
      '> > Sau',
    ]);
  });

  it('khối hỏng → data-error', () => {
    expect(preprocessQuizEmbeds(':::quiz item="qa"', N)).toContain('data-error="ref"');
  });
});

describe('embedFromRaw (nonce + regex thuộc tính)', () => {
  const raw = (attrs: string) => `<sv-quiz data-sv="${N}" ${attrs}>\n</sv-quiz>`;

  it('đúng nonce → phần tử sv-quiz', () => {
    expect(embedFromRaw(raw('data-item="qa" data-ref="p1/1"'), N)).toMatchObject({
      tagName: 'sv-quiz',
      properties: { dataItem: 'qa', dataRef: 'p1/1' },
    });
  });

  it('sai / thiếu nonce → null (HTML thô người soạn tự gõ)', () => {
    expect(embedFromRaw(raw('data-item="qa" data-ref="p1/1"'), 'khac')).toBeNull();
    expect(embedFromRaw('<sv-quiz data-item="qa" data-ref="p1/1">\n</sv-quiz>', N)).toBeNull();
  });

  it('giá trị sai regex / thiếu ref / hai dạng cùng lúc → khung lỗi', () => {
    for (const attrs of [
      'data-item="QA" data-ref="p1/1"',
      'data-item="qa"',
      'data-inline="ab+c"',
      'data-item="qa" data-ref="p1/1" data-inline="abc"',
      'data-ref="p1/1"',
      'data-error="Xy"',
    ]) {
      expect(embedFromRaw(raw(attrs), N)?.properties).toEqual({ dataError: 'syntax' });
    }
  });

  it('giá trị có < > hoặc nháy → không khớp dạng, để nguyên HTML thô (bị lọc sau đó)', () => {
    expect(embedFromRaw(raw('data-error="<x>"'), N)).toBeNull();
    expect(embedFromRaw(raw('data-item="a" onclick="x" data-ref="p1/1"'), N)).toBeNull();
  });

  it('thuộc tính lạ bị bỏ', () => {
    expect(
      embedFromRaw(raw('data-item="qa" data-ref="p1/1" data-onclick="x"'), N)?.properties,
    ).toEqual({ dataItem: 'qa', dataRef: 'p1/1' });
  });

  it('regex của sanitize chặn ký tự nguy hiểm', () => {
    expect(QUIZ_EMBED_PATTERNS.dataInline.test('a"onload="x')).toBe(false);
    expect(QUIZ_EMBED_PATTERNS.dataItem.test('qa" onmouseover="x')).toBe(false);
    expect(QUIZ_EMBED_PATTERNS.dataRef.test('p1/1,javascript:x')).toBe(false);
  });
});

describe('Markdown bài học: hiển thị câu hỏi nhúng', () => {
  it('câu inline hiện thành khung câu hỏi, đáp án ẩn tới khi trả lời', async () => {
    const user = userEvent.setup();
    const c = await renderLesson(
      `## Mục 1\n\n:::quiz\n${JSON.stringify(QUESTION)}\n:::\n\n## Mục 2`,
    );
    expect(await screen.findByText('2 + 2 = ?')).toBeTruthy();
    expect(c.querySelector('sv-quiz')).toBeNull();
    expect(screen.queryByText('Bốn.')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /4/ }));
    expect(await screen.findByText('Bốn.')).toBeTruthy();
    expect(screen.getAllByText('Chính xác!').length).toBeGreaterThan(0);
  });

  it('id heading sau khối vẫn khớp mục lục đã lưu', async () => {
    const body = [
      '## Mục 1',
      '',
      ':::quiz',
      '{',
      '  "stem": "Đúng?",',
      '  "type": "true_false",',
      '  "answer": true',
      '}',
      ':::',
      '',
      '## Mục 2',
      ':::quiz item="qa" ref="p1/1"',
      '## Mục 2',
    ].join('\n');
    const c = await renderLesson(body);
    await screen.findByText('Đúng?');
    const ids = Array.from(c.querySelectorAll('h2')).map((h) => h.id);
    expect(ids).toEqual(computeToc(body).map((e) => `h-${e.slug}`));
    expect(ids).toEqual(['h-muc-1', 'h-muc-2', 'h-muc-2-1']);
  });

  it('khối trong code fence hiện nguyên chữ', async () => {
    const c = await renderLesson('```md\n:::quiz item="qa" ref="p1/1"\n```');
    await waitFor(() => expect(c.querySelector('pre')?.textContent).toContain(':::quiz item="qa"'));
    expect(c.querySelector('[data-quiz-embed]')).toBeNull();
  });

  it('khối trong code fence của callout hiện nguyên chữ, không thành <sv-quiz>', async () => {
    const src = '> [!TIP]\n> ```md\n> :::quiz item="qa" ref="p1/1"\n> ```';
    expect(preprocessQuizEmbeds(src, N)).toBe(src);
    const c = await renderLesson(src);
    await waitFor(() => expect(c.querySelector('pre')?.textContent).toContain(':::quiz item="qa"'));
    expect(c.textContent).not.toContain('sv-quiz');
    expect(c.querySelector('[data-quiz-embed]')).toBeNull();
  });

  it('khối inline thiếu ::: đóng: JSON (đáp án, giải thích) không hiện thành chữ', async () => {
    const src = `Mở đầu\n\n:::quiz\n${JSON.stringify({ ...QUESTION, explanation: 'Lý do bí mật' })}\n\nĐoạn sau\n\n## Mục`;
    const c = await renderLesson(src);
    await screen.findByText('Đoạn sau');
    await waitFor(() => expect(c.querySelector('[data-quiz-embed="error"]')).not.toBeNull());
    expect(c.textContent).not.toContain('Lý do bí mật');
    expect(c.textContent).not.toContain('"answer"');
    expect(c.querySelector('h2')?.textContent).toBe('Mục');
  });

  it('khối trong callout hiện bên trong callout', async () => {
    const c = await renderLesson(`> [!NOTE]\n> :::quiz\n> ${JSON.stringify(QUESTION)}\n> :::`);
    await screen.findByText('2 + 2 = ?');
    expect(
      c.querySelector('aside[data-callout="note"] [data-quiz-embed="question"]'),
    ).not.toBeNull();
  });

  it('<sv-quiz> người soạn tự gõ không thành câu hỏi', async () => {
    const data = encodeBase64Url(JSON.stringify(QUESTION));
    const c = await renderLesson(`Trước\n\n<sv-quiz data-inline="${data}">\n</sv-quiz>\n\nSau`);
    await screen.findByText('Sau');
    expect(c.querySelector('[data-quiz-embed]')).toBeNull();
    expect(c.querySelector('sv-quiz')).toBeNull();
  });

  it('ngoài bài học (không headingIds) :::quiz là chữ thường, như bản web cũ', async () => {
    const c = await renderLesson(':::quiz item="qa" ref="p1/1"', false);
    await waitFor(() => expect(c.textContent).toContain(':::quiz item="qa" ref="p1/1"'));
    expect(c.querySelector('[data-quiz-embed]')).toBeNull();
  });

  it('XSS trong JSON inline: HTML thô bị bỏ, link javascript: không bấm được', async () => {
    const evil = {
      stem: 'Đề <img src=x onerror="alert(1)"> [bấm](javascript:alert(1)) <script>alert(1)</script>',
      options: ['<iframe src="https://evil.example"></iframe>A', 'B'],
      answer: 'A',
      explanation: '<svg onload="alert(1)"></svg>',
    };
    const c = await renderLesson(`:::quiz\n${JSON.stringify(evil)}\n:::`);
    await screen.findByText(/Đề/);
    expect(c.querySelector('img, iframe, script, svg:not(.lucide)')).toBeNull();
    expect(c.querySelector('a[href^="javascript"]')).toBeNull();
    for (const el of c.querySelectorAll('*')) {
      for (const attr of el.getAttributeNames()) expect(attr.startsWith('on')).toBe(false);
    }
  });

  it('khối hỏng: khung lỗi trong xem trước (không có bài đang đọc)', async () => {
    const c = await renderLesson(':::quiz item="qa"');
    await waitFor(() => expect(c.querySelector('[data-quiz-embed="error"]')).not.toBeNull());
    expect(c.textContent).toContain('ref=');
  });
});
