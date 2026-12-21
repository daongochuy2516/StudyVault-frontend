import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmbeddedQuestion } from '../../api/embeds';
import { preloadMarkdownChunks } from '../../components/Markdown';
import { encodeBase64Url } from '../../formats/quizBlocks';
import { LessonItemContext } from './annotations/lessonItemContext';
import QuizEmbed from './QuizEmbed';

// P6-16: khung câu hỏi :::quiz. Chấm trên máy, đáp án / giải thích ẩn tới khi trả lời, "Làm lại";
// khối hỏng / câu không tìm thấy: người soạn thấy khung lỗi, người học không thấy gì.

const embedState = vi.hoisted(() => ({
  rows: [] as EmbeddedQuestion[],
  canEdit: false,
  failed: false,
  calls: [] as unknown[][],
}));

vi.mock('../../api/embeds', () => ({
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
});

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
      answer: 'a',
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
    await user.click(screen.getByRole('radio', { name: /Đúng/ }));
    expect(screen.getAllByText('Chính xác!').length).toBeGreaterThan(0);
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
});
