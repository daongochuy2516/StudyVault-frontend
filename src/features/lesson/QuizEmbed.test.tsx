import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmbeddedQuestion } from '../../api/embeds';
import { ApiError } from '../../api/errors';
import { preloadMarkdownChunks } from '../../components/Markdown';
import { encodeBase64Url } from '../../formats/quizBlocks';
import { LessonItemContext } from './annotations/lessonItemContext';
import QuizEmbed from './QuizEmbed';

// P6-16: khung câu hỏi :::quiz. Câu inline chấm trên máy; câu tham chiếu chấm trên máy chủ
// (check_embedded_answers, 023): đang chấm, đúng / sai, đáp án + giải thích khi chấm được, mất mạng
// → báo cần mạng + Thử lại. Đáp án / giải thích ẩn tới khi trả lời, "Làm lại"; khối hỏng / câu không
// tìm thấy: người soạn thấy khung lỗi, người học không thấy gì.

const embedState = vi.hoisted(() => ({
  rows: [] as EmbeddedQuestion[],
  canEdit: false,
  failed: false,
  calls: [] as unknown[][],
}));

// check_embedded_answers đi qua useMutation thật; chỉ callRpc là giả.
const rpc = vi.hoisted(() => ({
  call: vi.fn<(fn: string, args: Record<string, unknown>) => Promise<unknown>>(),
}));
vi.mock('../../api/untyped', () => ({ callRpc: rpc.call }));

// Ký URL ảnh: tên có trong danh sách → URL giả. Ghi lại danh sách để kiểm provider lồng.
const assetState = vi.hoisted(() => ({ lists: [] as unknown[] }));
vi.mock('../../api/assets', () => ({
  useAssetUrls: (assets?: { name: string }[]) => {
    assetState.lists.push(assets);
    const names = new Set((assets ?? []).map((a) => a.name));
    return {
      resolve: (n: string) => (names.has(n) ? `https://cdn.test/${n}` : undefined),
      pending: false,
      error: null,
    };
  },
}));

vi.mock('../../api/embeds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/embeds')>()),
  useEmbeddedQuestions: (...args: unknown[]) => {
    embedState.calls.push(args);
    return {
      isPending: false,
      isError: embedState.failed,
      error: embedState.failed ? new Error('mạng') : null,
      data: embedState.failed ? undefined : embedState.rows,
      refetch: vi.fn<() => void>(),
    };
  },
}));
vi.mock('../../api/lessons', () => ({
  useLesson: () => ({ data: { space_id: 'sp1' } }),
}));
vi.mock('../../api/spaces', () => ({
  useSpaceRights: () => ({ data: { canEdit: embedState.canEdit, canManage: false } }),
}));

beforeAll(async () => {
  await preloadMarkdownChunks();
});

beforeEach(() => {
  embedState.rows = [];
  embedState.canEdit = false;
  embedState.failed = false;
  embedState.calls = [];
  assetState.lists = [];
  rpc.call.mockReset();
});

/** Trả lời của check_embedded_answers cho một câu. */
function checked(row: Record<string, unknown>, assets: unknown[] = []) {
  return { results: [row], assets };
}

function wrap(ui: ReactNode, inReader = false) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      {inReader ? (
        <LessonItemContext.Provider value={{ itemId: 'lesson1' }}>{ui}</LessonItemContext.Provider>
      ) : (
        ui
      )}
    </QueryClientProvider>,
  );
}

const inline = (q: unknown) => encodeBase64Url(JSON.stringify(q));

describe('QuizEmbed: câu inline', () => {
  it('một đáp án: chọn là chấm, hiện giải thích; Làm lại xoá kết quả', async () => {
    const user = userEvent.setup();
    wrap(
      <QuizEmbed
        inline={inline({
          stem: 'Thủ đô?',
          options: ['Huế', 'Hà Nội'],
          answer: 'B',
          explanation: 'Từ 1010.',
        })}
      />,
    );
    expect(screen.getByText('Thủ đô?')).toBeTruthy();
    expect(screen.queryByText('Từ 1010.')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Huế/ }));
    expect(screen.getAllByText('Chưa đúng.').length).toBeGreaterThan(0);
    expect(await screen.findByText('Từ 1010.')).toBeTruthy();
    // Đã chấm: bấm phương án khác không đổi kết quả.
    await user.click(screen.getByRole('radio', { name: /Hà Nội/ }));
    expect(screen.queryByText('Chính xác!')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Làm lại' }));
    expect(screen.queryByText('Từ 1010.')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Hà Nội/ }));
    expect(screen.getAllByText('Chính xác!').length).toBeGreaterThan(0);
    // Câu inline: nội dung nằm trong bài, không gọi máy chủ.
    expect(rpc.call).not.toHaveBeenCalled();
  });

  it('nhiều đáp án: phải bấm Kiểm tra, chọn thiếu là sai', async () => {
    const user = userEvent.setup();
    wrap(
      <QuizEmbed
        inline={inline({
          stem: 'Số chẵn',
          type: 'multiple',
          options: ['2', '3', '4'],
          answer: ['A', 'C'],
        })}
      />,
    );
    const check = screen.getByRole('button', { name: 'Kiểm tra' });
    expect((check as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: /^A/ }));
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(screen.getAllByText('Chưa đúng.').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Làm lại' }));
    await user.click(screen.getByRole('checkbox', { name: /^A/ }));
    await user.click(screen.getByRole('checkbox', { name: /^C/ }));
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(screen.getAllByText('Chính xác!').length).toBeGreaterThan(0);
  });

  it('điền đáp án ngắn: chấm không phân biệt dấu / hoa thường, hiện đáp án chấp nhận', async () => {
    const user = userEvent.setup();
    wrap(
      <QuizEmbed inline={inline({ stem: 'Thủ đô?', type: 'short_text', answer: ['Hà Nội'] })} />,
    );
    await user.type(screen.getByLabelText('Câu trả lời của bạn'), '  ha NOI ');
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(screen.getAllByText('Chính xác!').length).toBeGreaterThan(0);
    expect(screen.getByText('Đáp án chấp nhận: Hà Nội')).toBeTruthy();
  });

  it('JSON sai schema: khung lỗi trong xem trước, có tên trường', () => {
    wrap(<QuizEmbed inline={inline({ stem: 'x', options: ['A', 'B'], answer: 'E' })} />);
    const note = screen.getByRole('note');
    expect(note.textContent).toContain('Đáp án');
  });

  it('data-inline giải mã không được → khung lỗi JSON', () => {
    wrap(<QuizEmbed inline="!!!" />);
    expect(screen.getByRole('note').textContent).toContain('JSON');
  });
});

describe('QuizEmbed: khối hỏng chỉ người soạn thấy', () => {
  it('xem trước (không ở trình đọc): hiện khung lỗi', () => {
    wrap(<QuizEmbed error="unterminated" />);
    expect(screen.getByRole('note').textContent).toContain(':::');
  });

  it('trình đọc, người học: không hiện gì', () => {
    const { container } = wrap(<QuizEmbed error="syntax" />, true);
    expect(container.textContent).toBe('');
  });

  it('trình đọc, người sửa được: hiện khung lỗi', () => {
    embedState.canEdit = true;
    wrap(<QuizEmbed error="refs_limit" />, true);
    expect(screen.getByRole('note').textContent).toContain('50');
  });
});

describe('QuizEmbed: câu tham chiếu quiz', () => {
  const found: EmbeddedQuestion = {
    ref: { item: 'qa', section: 'p1', number: 12 },
    missing: false,
    sectionTitle: 'Phần 1',
    checkable: true,
    learnerHidden: false,
    assets: [],
    question: {
      id: 'q12',
      section_id: '',
      number: 12,
      type: 'true_false',
      stem_md: 'Vật chất có trước?',
      options: [
        { id: 'a', md: 'Đúng' },
        { id: 'b', md: 'Sai' },
      ],
      // Bước 2: get_embedded_questions không gửi đáp án; chấm trên máy chủ.
      answer: null,
      explanation_md: null,
      lock_options: false,
      tags: [],
      difficulty: null,
      source_ref: null,
      sort_order: 0,
      flags: [],
    },
  };
  const missing: EmbeddedQuestion = {
    ref: { item: 'qa', section: 'p1', number: 99 },
    missing: true,
  };

  it('xem trước: khung giữ chỗ, không gọi API', () => {
    wrap(<QuizEmbed item="qa" refs="p1/12,p1/99" />);
    expect(screen.getByText('Câu hỏi từ quiz “qa”: p1/12, p1/99')).toBeTruthy();
    expect(embedState.calls).toHaveLength(0);
  });

  it('trình đọc, người học: câu tìm thấy hiện, câu thiếu ẩn', async () => {
    const user = userEvent.setup();
    embedState.rows = [found, missing];
    wrap(<QuizEmbed item="qa" refs="p1/12,p1/99" />, true);
    expect(embedState.calls[0]).toEqual([
      'lesson1',
      'qa',
      [
        { section: 'p1', number: 12 },
        { section: 'p1', number: 99 },
      ],
    ]);
    expect(screen.getByText('Vật chất có trước?')).toBeTruthy();
    expect(screen.getByText(/Câu 12 · Phần 1/)).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
    rpc.call.mockResolvedValue(
      checked({ q: 'q12', checkable: true, ok: true, answer: 'a', explanation_md: null }),
    );
    await user.click(screen.getByRole('radio', { name: /Đúng/ }));
    expect((await screen.findAllByText('Chính xác!')).length).toBeGreaterThan(0);
    expect(rpc.call).toHaveBeenCalledWith('check_embedded_answers', {
      p_lesson_item_id: 'lesson1',
      p_answers: [{ q: 'q12', c: 'a' }],
    });
  });

  it('trình đọc, người học: mọi câu đều thiếu → không để lại khung rỗng', () => {
    embedState.rows = [missing, { ...missing, ref: { item: 'qa', section: 'p1', number: 98 } }];
    const { container } = wrap(<QuizEmbed item="qa" refs="p1/99,p1/98" />, true);
    expect(container.innerHTML).toBe('');
  });

  it('tải lỗi: nút "Thử lại" (không phải "Làm lại")', () => {
    embedState.failed = true;
    wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Làm lại' })).toBeNull();
  });

  it('khung lỗi câu thiếu không nói quiz phải xuất bản mới thấy (người soạn thấy cả quiz nháp)', () => {
    embedState.canEdit = true;
    embedState.rows = [missing];
    wrap(<QuizEmbed item="qa" refs="p1/99" />, true);
    expect(screen.getByRole('note').textContent).toContain(
      'người học chỉ thấy câu của quiz đã xuất bản',
    );
  });

  it('trình đọc, người sửa được: câu thiếu hiện khung lỗi', () => {
    embedState.canEdit = true;
    embedState.rows = [found, missing];
    wrap(<QuizEmbed item="qa" refs="p1/12,p1/99" />, true);
    expect(screen.getByRole('note').textContent).toContain('p1/99');
  });

  it('đang chấm: khoá phương án; chấm xong lộ đáp án, giải thích và ảnh lời giải (provider lồng)', async () => {
    const user = userEvent.setup();
    embedState.rows = [found];
    let resolve: (v: unknown) => void = () => {};
    rpc.call.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const { container } = wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    await user.click(screen.getByRole('radio', { name: /Sai/ }));
    expect(screen.getAllByText('Đang chấm…').length).toBeGreaterThan(0);
    expect(screen.getByRole('radio', { name: /Đúng/ }).getAttribute('aria-disabled')).toBe('true');
    // Chưa có đáp án: không phương án nào bị tô đúng.
    expect(screen.queryByText('Đáp án đúng')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Đúng/ }));
    expect(rpc.call).toHaveBeenCalledTimes(1);

    resolve(
      checked(
        {
          q: 'q12',
          checkable: true,
          ok: false,
          answer: 'a',
          explanation_md: 'Xem ![sơ đồ](asset:so-do.png)',
        },
        [{ name: 'so-do.png', storage_path: 'sp/quiz/so-do.png' }],
      ),
    );
    expect((await screen.findAllByText('Chưa đúng.')).length).toBeGreaterThan(0);
    expect(await screen.findByText('Giải thích')).toBeTruthy();
    // Đáp án từ máy chủ tô phương án đúng / sai.
    expect(screen.getByText('Đáp án đúng')).toBeTruthy();
    expect(screen.getByText('Bạn chọn, chưa đúng')).toBeTruthy();
    await waitFor(() =>
      expect(container.querySelector('img[src="https://cdn.test/so-do.png"]')).not.toBeNull(),
    );
    expect(assetState.lists).toContainEqual([
      { name: 'so-do.png', storage_path: 'sp/quiz/so-do.png' },
    ]);
    // Làm lại: chọn lại được, lần chấm sau gửi lựa chọn mới.
    rpc.call.mockResolvedValue(
      checked({ q: 'q12', checkable: true, ok: true, answer: 'a', explanation_md: null }),
    );
    await user.click(screen.getByRole('button', { name: 'Làm lại' }));
    expect(screen.queryByText('Giải thích')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Đúng/ }));
    expect((await screen.findAllByText('Chính xác!')).length).toBeGreaterThan(0);
    expect(rpc.call).toHaveBeenLastCalledWith('check_embedded_answers', {
      p_lesson_item_id: 'lesson1',
      p_answers: [{ q: 'q12', c: 'a' }],
    });
  });

  it('mất mạng: báo cần mạng, "Thử lại" gửi lại đúng lựa chọn', async () => {
    const user = userEvent.setup();
    embedState.rows = [found];
    rpc.call.mockRejectedValueOnce(new ApiError('network'));
    wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    await user.click(screen.getByRole('radio', { name: /Sai/ }));
    expect((await screen.findAllByText(/Cần kết nối mạng để chấm câu này/)).length).toBeGreaterThan(
      0,
    );
    expect(screen.queryByText('Chưa đúng.')).toBeNull();
    rpc.call.mockResolvedValueOnce(
      checked({ q: 'q12', checkable: true, ok: false, answer: 'a', explanation_md: null }),
    );
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect((await screen.findAllByText('Chưa đúng.')).length).toBeGreaterThan(0);
    expect(rpc.call).toHaveBeenCalledTimes(2);
    expect(rpc.call.mock.calls[1]?.[1]).toEqual({
      p_lesson_item_id: 'lesson1',
      p_answers: [{ q: 'q12', c: 'b' }],
    });
  });

  it('lỗi khác (không phải mạng): báo không chấm được kèm lý do', async () => {
    const user = userEvent.setup();
    embedState.rows = [found];
    rpc.call.mockRejectedValue(new ApiError('not_found'));
    wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    await user.click(screen.getByRole('radio', { name: /Sai/ }));
    expect((await screen.findAllByText(/^Không chấm được câu này\./)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Cần kết nối mạng/)).toBeNull();
  });

  it('server nói không chấm được (quiz vừa thành chỉ thi): báo, không lộ gì, Làm lại', async () => {
    const user = userEvent.setup();
    embedState.rows = [found];
    rpc.call.mockResolvedValue(checked({ q: 'q12', checkable: false }));
    wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    await user.click(screen.getByRole('radio', { name: /Đúng/ }));
    expect((await screen.findAllByText(/hiện không chấm được/)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Chính xác!')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Làm lại' }));
    expect(screen.queryByText(/hiện không chấm được/)).toBeNull();
  });

  it('điền đáp án ngắn: gửi chuỗi, hiện đáp án chấp nhận từ máy chủ', async () => {
    const user = userEvent.setup();
    embedState.rows = [
      {
        ...found,
        question: { ...found.question, id: 'q13', type: 'short_text', options: [] },
      } as EmbeddedQuestion,
    ];
    rpc.call.mockResolvedValue(
      checked({ q: 'q13', checkable: true, ok: true, answer: ['Hà Nội'], explanation_md: null }),
    );
    wrap(<QuizEmbed item="qa" refs="p1/13" />, true);
    await user.type(screen.getByLabelText('Câu trả lời của bạn'), 'ha noi');
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(await screen.findByText('Đáp án chấp nhận: Hà Nội')).toBeTruthy();
    expect(rpc.call).toHaveBeenCalledWith('check_embedded_answers', {
      p_lesson_item_id: 'lesson1',
      p_answers: [{ q: 'q13', c: 'ha noi' }],
    });
  });

  it('ảnh đề / phương án hiện trước khi chấm; ảnh lời giải thêm sau khi chấm', async () => {
    const user = userEvent.setup();
    const stemImg = { name: 'de.png', storage_path: 'sp/qa/de.png' };
    const optImg = { name: 'pa.png', storage_path: 'sp/qa/pa.png' };
    const explImg = { name: 'giai.png', storage_path: 'sp/qa/giai.png' };
    embedState.rows = [
      {
        ...found,
        assets: [stemImg, optImg],
        question: {
          ...found.question,
          type: 'single',
          stem_md: 'Hình nào? ![đề](asset:de.png)',
          options: [
            { id: 'a', md: '![hình A](asset:pa.png)' },
            { id: 'b', md: 'Chữ' },
          ],
        },
      } as EmbeddedQuestion,
    ];
    const { container } = wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    // Chưa chấm, chưa gọi máy chủ: ảnh đề và ảnh phương án đã có URL.
    await waitFor(() => {
      expect(container.querySelector('img[src="https://cdn.test/de.png"]')).not.toBeNull();
      expect(container.querySelector('img[src="https://cdn.test/pa.png"]')).not.toBeNull();
    });
    expect(rpc.call).not.toHaveBeenCalled();
    rpc.call.mockResolvedValue(
      checked(
        {
          q: 'q12',
          checkable: true,
          ok: true,
          answer: 'a',
          explanation_md: 'Xem ![giải](asset:giai.png)',
        },
        [explImg, stemImg],
      ),
    );
    await user.click(screen.getByRole('radio', { name: /^A/ }));
    await waitFor(() =>
      expect(container.querySelector('img[src="https://cdn.test/giai.png"]')).not.toBeNull(),
    );
    expect(container.querySelector('img[src="https://cdn.test/pa.png"]')).not.toBeNull();
    // Gộp theo tên, không trùng.
    expect(assetState.lists).toContainEqual([stemImg, optImg, explImg]);
  });

  it('nhiều đáp án: gửi mảng sau khi bấm Kiểm tra', async () => {
    const user = userEvent.setup();
    embedState.rows = [
      {
        ...found,
        question: {
          ...found.question,
          id: 'q14',
          type: 'multiple',
          stem_md: 'Số chẵn',
          options: [
            { id: 'a', md: '2' },
            { id: 'b', md: '3' },
            { id: 'c', md: '4' },
          ],
        },
      } as EmbeddedQuestion,
    ];
    rpc.call.mockResolvedValue(
      checked({ q: 'q14', checkable: true, ok: true, answer: ['a', 'c'], explanation_md: null }),
    );
    wrap(<QuizEmbed item="qa" refs="p1/14" />, true);
    await user.click(screen.getByRole('checkbox', { name: /^A/ }));
    await user.click(screen.getByRole('checkbox', { name: /^C/ }));
    // Chọn chưa gửi: nhiều đáp án phải bấm Kiểm tra.
    expect(rpc.call).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect((await screen.findAllByText('Chính xác!')).length).toBeGreaterThan(0);
    expect(rpc.call).toHaveBeenCalledWith('check_embedded_answers', {
      p_lesson_item_id: 'lesson1',
      p_answers: [{ q: 'q14', c: ['a', 'c'] }],
    });
    expect(screen.getAllByText('Đáp án đúng')).toHaveLength(2);
  });

  it('payload bước 1 còn đáp án: không tô phương án nào trước khi máy chủ chấm', async () => {
    const user = userEvent.setup();
    embedState.rows = [
      {
        ...found,
        question: { ...found.question, answer: 'a', explanation_md: 'Lời giải bước 1' },
      },
    ];
    rpc.call.mockReturnValue(new Promise(() => {}));
    wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    expect(screen.queryByText('Đáp án đúng')).toBeNull();
    expect(screen.queryByText('Lời giải bước 1')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Sai/ }));
    expect(screen.getAllByText('Đang chấm…').length).toBeGreaterThan(0);
    expect(screen.queryByText('Đáp án đúng')).toBeNull();
    expect(screen.queryByText('Bạn chọn, chưa đúng')).toBeNull();
    expect(screen.queryByText('Lời giải bước 1')).toBeNull();
  });

  it('server báo trước không chấm được: khoá câu, không gọi máy chủ, không có Làm lại', async () => {
    const user = userEvent.setup();
    embedState.rows = [{ ...found, checkable: false }];
    wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    expect(screen.getAllByText(/chưa trả lời được/).length).toBeGreaterThan(0);
    expect(screen.getByRole('radio', { name: /Đúng/ }).getAttribute('aria-disabled')).toBe('true');
    await user.click(screen.getByRole('radio', { name: /Đúng/ }));
    expect(rpc.call).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Làm lại' })).toBeNull();
  });

  it('người soạn: câu của quiz chỉ cho thi hiện kèm khung nhắc người học không thấy', () => {
    embedState.canEdit = true;
    embedState.rows = [{ ...found, learnerHidden: true }];
    wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    const note = screen.getByRole('note');
    expect(note.textContent).toContain('Người học không thấy câu này');
    expect(note.textContent).toContain('chỉ cho thi');
    // Câu vẫn hiện (người soạn thử được).
    expect(screen.getByText('Vật chất có trước?')).toBeTruthy();
  });

  it('không phải người soạn: không có khung nhắc dù cờ learnerHidden bật', () => {
    embedState.rows = [{ ...found, learnerHidden: true }];
    wrap(<QuizEmbed item="qa" refs="p1/12" />, true);
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByText('Vật chất có trước?')).toBeTruthy();
  });
});
