import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { ApiError } from '../../api/errors';
import { ToastProvider } from '../../components/ui';
import {
  answer,
  buildSession,
  createMemoryStorage,
  finish,
  goto,
  next as nextQuestion,
  PROGRESS_KEY,
  saveSession,
  select,
  sessionKey,
  type Session,
} from './engine';
import { config, q } from './engine/testing';
import QuizPage, { QuizPlayer } from './QuizPage';
import { DEFAULT_QUIZ_SETTINGS, type QuizData } from './types';

const ITEM = 'item-1';

const quiz: QuizData = {
  item_id: ITEM,
  language: 'vi',
  settings: DEFAULT_QUIZ_SETTINGS,
  question_count: 4,
  updated_at: '2026-01-01T00:00:00Z',
  sections: [
    { id: 's1', key: 'c1', title: 'Chương 1', description: null, sort_order: 0 },
    { id: 's2', key: 'c2', title: 'Chương 2', description: null, sort_order: 1 },
  ],
  questions: [
    q({
      id: 'q1',
      section_id: 's1',
      number: 1,
      stem_md: 'Vật chất là gì?',
      options: [
        { id: 'a', md: 'Phạm trù triết học' },
        { id: 'b', md: 'Một đồ vật' },
        { id: 'c', md: 'Năng lượng' },
        { id: 'd', md: 'Ý niệm' },
      ],
      answer: 'a',
      explanation_md: 'Theo định nghĩa của Lênin.',
    }),
    q({
      id: 'q2',
      section_id: 's1',
      number: 2,
      stem_md: 'Ý thức là gì?',
      options: [
        { id: 'a', md: 'Một đồ vật' },
        { id: 'b', md: 'Sự phản ánh thế giới' },
      ],
      answer: 'b',
      explanation_md: 'Ý thức phản ánh hiện thực khách quan.',
    }),
    q({
      id: 'q3',
      section_id: 's2',
      number: 1,
      type: 'multiple',
      stem_md: 'Chọn các hình thái ý thức xã hội',
      options: [
        { id: 'a', md: 'Đạo đức' },
        { id: 'b', md: 'Máy móc' },
        { id: 'c', md: 'Pháp quyền' },
      ],
      answer: ['a', 'c'],
    }),
    q({
      id: 'q4',
      section_id: 's2',
      number: 2,
      type: 'true_false',
      stem_md: 'Thực tiễn là tiêu chuẩn của chân lý',
      options: [
        { id: 'a', md: 'Đúng' },
        { id: 'b', md: 'Sai' },
      ],
      answer: 'a',
    }),
  ],
};

let quizState: { data?: QuizData; isPending: boolean; isError: boolean; error: unknown } = {
  data: quiz,
  isPending: false,
  isError: false,
  error: null,
};

// Kho nhỏ để test đổi dữ liệu quiz giữa chừng (tải lại sau khi người soạn sửa).
const quizListeners = new Set<() => void>();
function setQuizState(next: typeof quizState) {
  quizState = next;
  for (const l of quizListeners) l();
}

vi.mock('../../api/quizzes', () => ({
  useQuiz: () => {
    const state = useSyncExternalStore(
      (cb) => {
        quizListeners.add(cb);
        return () => quizListeners.delete(cb);
      },
      () => quizState,
    );
    return { ...state, isFetching: false, refetch: vi.fn<() => void>() };
  },
}));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

function renderQuiz(search = '') {
  const router = createMemoryRouter(
    [
      {
        path: '/s/:spaceSlug/:itemSlug',
        element: (
          <>
            <QuizPage
              itemId={ITEM}
              title="Triết học"
              summary={null}
              isDraft={false}
              backHref="/s/triet"
            />
            <LocationProbe />
          </>
        ),
      },
    ],
    { initialEntries: [`/s/triet/quiz${search}`] },
  );
  return render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
}

function urlParams(): URLSearchParams {
  return new URLSearchParams(screen.getByTestId('location').textContent ?? '');
}

function seedPrefs(extra: Record<string, unknown> = {}) {
  localStorage.setItem(
    PROGRESS_KEY,
    JSON.stringify({
      version: 1,
      wrong: {},
      prefs: {
        mode: 'practice',
        count: null,
        timeMin: null,
        shuffleQuestions: false,
        shuffleOptions: false,
      },
      ...extra,
    }),
  );
}

function seedSession(s: Session) {
  saveSession(localStorage, s);
}

beforeEach(() => {
  localStorage.clear();
  quizState = { data: quiz, isPending: false, isError: false, error: null };
});

afterEach(() => {
  vi.useRealTimers();
});

describe('QuizPage', () => {
  it('thiết lập → luyện tập: chọn là biết đúng / sai, có giải thích', async () => {
    const user = userEvent.setup();
    seedPrefs();
    renderQuiz();

    expect(screen.getByRole('heading', { name: 'Triết học' })).toBeInTheDocument();
    expect(screen.getByText('câu sẽ được làm').parentElement).toHaveTextContent(
      '4 câu sẽ được làm',
    );
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));

    expect(urlParams().get('view')).toBe('play');
    expect(screen.getByText('Câu 1/4')).toBeInTheDocument();
    expect(screen.getByText('Vật chất là gì?')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ }));
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chính xác!');
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Câu tiếp/ }));
    expect(screen.getByText('Câu 2/4')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Một đồ vật/ }));
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chưa đúng. Đáp án đúng: B');
    expect(screen.getByText('Ý thức phản ánh hiện thực khách quan.')).toBeInTheDocument();

    // Phiên được lưu sau mỗi thao tác
    const saved = JSON.parse(localStorage.getItem(sessionKey(ITEM)) ?? '{}') as {
      session: Session;
    };
    expect(saved.session.answers).toEqual({ q1: 'a', q2: 'a' });
  });

  it('câu nhiều đáp án: bật / tắt rồi bấm Kiểm tra; phím số chọn phương án', async () => {
    const user = userEvent.setup();
    seedSession(
      buildSession(quiz, config({ sectionIds: ['s2'] }), 1, Date.now()), // q3, q4
    );
    renderQuiz('?view=play');

    expect(screen.getByText('Chọn tất cả phương án đúng.')).toBeInTheDocument();
    await user.keyboard('1');
    await user.keyboard('3');
    expect(screen.getByRole('checkbox', { name: /Đạo đức/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.click(screen.getByRole('button', { name: /Kiểm tra/ }));
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chính xác!');
  });

  it('thi thử hết giờ thì tự nộp (đồng hồ giả)', () => {
    vi.useFakeTimers();
    let s = buildSession(quiz, config({ mode: 'exam', timeLimitSec: 60 }), 1, Date.now());
    s = select(s, quiz.questions[0]!, 'a');
    seedSession(s);
    renderQuiz('?view=play');

    expect(screen.getByTestId('quiz-timer')).toHaveTextContent('01:00');
    // Thi thử: chọn rồi không lộ đúng / sai
    expect(screen.queryByText('Chính xác!')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(61_000);
    });

    expect(screen.getByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    expect(screen.getByText('Hết giờ, đã tự nộp')).toBeInTheDocument();
    expect(urlParams().get('view')).toBe('result');
    expect(screen.getByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
  });

  it('mở lại hỏi tiếp tục phiên dở; "Làm từ đầu" xoá phiên', async () => {
    const user = userEvent.setup();
    let s = buildSession(quiz, config(), 1, Date.now());
    s = select(s, quiz.questions[0]!, 'a');
    seedSession(s);
    renderQuiz();

    expect(screen.getByRole('heading', { name: 'Tiếp tục phiên dở?' })).toBeInTheDocument();
    expect(screen.getByText(/đã làm 1\/4 câu/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(urlParams().get('view')).toBe('play');
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chính xác!');

    await user.click(screen.getByRole('button', { name: 'Thoát' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Thoát' }));
    expect(urlParams().get('view')).toBe('setup');

    await user.click(screen.getByRole('button', { name: 'Làm từ đầu' }));
    expect(screen.queryByRole('heading', { name: 'Tiếp tục phiên dở?' })).not.toBeInTheDocument();
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
  });

  it('?view=play không có phiên thì về màn Thiết lập', async () => {
    renderQuiz('?view=play');
    expect(screen.getByRole('button', { name: /Bắt đầu/ })).toBeInTheDocument();
    await waitFor(() => expect(urlParams().get('view')).toBe('setup'));
  });

  it('nộp bài cập nhật câu sai; xem lại có lọc trên URL', async () => {
    const user = userEvent.setup();
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = answer(s, 'q1', 'a'); // đúng
    s = answer(s, 'q2', 'a'); // sai
    seedSession(s);
    renderQuiz('?view=play');

    await user.click(screen.getAllByRole('button', { name: /Nộp bài/ })[0]!);
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('Còn 2 câu chưa làm, sẽ tính là bỏ trống.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    expect(screen.getByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    const progress = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}') as {
      wrong: Record<string, string[]>;
    };
    expect(progress.wrong[ITEM]).toEqual(['q2']);

    // L16: có câu sai thì mở thẳng bộ lọc "Sai"
    await user.click(screen.getByRole('button', { name: /Xem lại đáp án/ }));
    expect(urlParams().get('view')).toBe('review');
    expect(urlParams().get('filter')).toBe('wrong');
    expect(screen.getByRole('button', { name: /^Sai/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Ý thức là gì?')).toBeInTheDocument();
    expect(screen.queryByText('Vật chất là gì?')).not.toBeInTheDocument();
    expect(screen.getByText('Bạn chọn')).toBeInTheDocument();
    // Thi thử, showExplanationInExam mặc định tắt: có đúng / sai + đáp án, không có giải thích
    expect(screen.queryByText('Ý thức phản ánh hiện thực khách quan.')).not.toBeInTheDocument();
    expect(screen.getByTestId('quiz-explanations-hidden')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Tất cả/ }));
    expect(urlParams().get('filter')).toBeNull();
    expect(screen.getAllByRole('listitem').filter((li) => li.closest('ol'))).toHaveLength(4);
  });

  it('L16: không sai mà có bỏ trống → mở bộ lọc "Bỏ trống"; đúng hết → "Tất cả"', async () => {
    const user = userEvent.setup();
    let s = buildSession(quiz, config({ mode: 'exam', sectionIds: ['s1'] }), 1, Date.now());
    s = finish(answer(s, 'q1', 'a'), Date.now()); // q1 đúng, q2 bỏ trống
    seedSession(s);
    const { unmount } = renderQuiz('?view=result');
    await user.click(screen.getByRole('button', { name: /Xem lại đáp án/ }));
    expect(urlParams().get('filter')).toBe('blank');
    expect(screen.getByRole('button', { name: /^Bỏ trống/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    unmount();

    s = buildSession(quiz, config({ mode: 'exam', sectionIds: ['s1'] }), 1, Date.now());
    s = finish(answer(answer(s, 'q1', 'a'), 'q2', 'b'), Date.now());
    seedSession(s);
    renderQuiz('?view=result');
    await user.click(screen.getByRole('button', { name: /Xem lại đáp án/ }));
    expect(urlParams().get('view')).toBe('review');
    expect(urlParams().get('filter')).toBeNull();
    expect(screen.getByRole('button', { name: /^Tất cả/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('màn kết quả: Làm lại câu sai tạo phiên mới chỉ gồm câu sai + bỏ trống', async () => {
    const user = userEvent.setup();
    let s = buildSession(quiz, config(), 1, Date.now());
    s = answer(s, 'q1', 'a');
    s = answer(s, 'q2', 'a');
    s = finish(s, Date.now());
    seedSession(s);
    renderQuiz('?view=result');

    await user.click(screen.getByRole('button', { name: 'Làm lại câu sai (3)' }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
    expect(screen.getByText('Câu 1/3')).toBeInTheDocument();
    expect(screen.getByText('Ý thức là gì?')).toBeInTheDocument();
  });

  it('luyện tập: bấm phương án rồi Enter sang câu tiếp; F đánh dấu', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    renderQuiz('?view=play');

    await user.click(screen.getByRole('radio', { name: /Năng lượng/ }));
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chưa đúng. Đáp án đúng: A');
    await user.keyboard('{Enter}');
    expect(screen.getByText('Câu 2/4')).toBeInTheDocument();
    await user.keyboard('f');
    expect(screen.getByRole('button', { name: 'Bỏ đánh dấu' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByText('Câu 1/4')).toBeInTheDocument();
  });

  it('URL ?view=review&filter=blank mở đúng bộ lọc', () => {
    let s = buildSession(quiz, config(), 1, Date.now());
    s = answer(s, 'q1', 'a');
    s = finish(s, Date.now());
    seedSession(s);
    renderQuiz('?view=review&filter=blank');
    expect(screen.getByRole('button', { name: /^Bỏ trống/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByText('Vật chất là gì?')).not.toBeInTheDocument();
    expect(screen.getByText('Ý thức là gì?')).toBeInTheDocument();
  });

  it('kho đáp án tìm không dấu và tô sáng từ khớp', async () => {
    const user = userEvent.setup();
    renderQuiz('?view=bank');
    expect(screen.getByText('4 câu')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Tìm câu hỏi' }), 'vat chat');
    expect(await screen.findByText('1 câu khớp')).toBeInTheDocument();
    const mark = screen.getByText('Vật chất', { selector: 'mark' });
    expect(mark).toBeInTheDocument();
    expect(screen.queryByText('Ý thức là gì?')).not.toBeInTheDocument();
    await waitFor(() => expect(urlParams().get('q')).toBe('vat chat'));

    await user.click(screen.getByRole('button', { name: 'Thẻ' }));
    expect(urlParams().get('display')).toBe('cards');
    expect(screen.queryByText('Phạm trù triết học')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem đáp án' }));
    expect(screen.getByText('Phạm trù triết học')).toBeInTheDocument();
  });

  it('Ctrl K ở màn Thiết lập mở kho đáp án và focus ô tìm', async () => {
    const user = userEvent.setup();
    renderQuiz();
    await user.keyboard('{Control>}k{/Control}');
    expect(urlParams().get('view')).toBe('bank');
    expect(screen.getByRole('searchbox', { name: 'Tìm câu hỏi' })).toHaveFocus();
  });

  it('làm lại câu sai đã lưu; xoá toàn bộ dữ liệu của khách', async () => {
    const user = userEvent.setup();
    seedPrefs({ wrong: { [ITEM]: ['q2', 'q4', 'deleted-question'] } });
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    // Khoá khác của app (mục mở gần đây): "Xoá toàn bộ" không xoá nên dung lượng cũng không tính
    localStorage.setItem('sv:recent:v1', JSON.stringify([{ id: 'x', title: 'Một mục' }]));
    renderQuiz();

    expect(screen.getByRole('button', { name: 'Làm lại 2 câu sai' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dữ liệu của tôi' }));
    expect(screen.getByText('Quiz này: 2 câu từng làm sai.')).toBeInTheDocument();
    expect(screen.getByTestId('quiz-data-bytes').textContent).not.toBe('0 B');
    await user.click(screen.getByRole('button', { name: 'Xoá toàn bộ dữ liệu' }));
    const confirm = screen.getByRole('dialog', { name: 'Xoá toàn bộ dữ liệu làm bài?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá hết' }));

    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
    expect(localStorage.getItem('sv:recent:v1')).not.toBeNull();
    expect(screen.getByTestId('quiz-data-bytes')).toHaveTextContent('0 B');
    expect(screen.getByText('Quiz này chưa có câu sai nào được lưu.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Làm lại 2 câu sai/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tiếp tục phiên dở?' })).not.toBeInTheDocument();
  });

  it('nhập sao lưu sai định dạng thì báo lỗi', async () => {
    const user = userEvent.setup();
    renderQuiz();
    await user.click(screen.getByRole('button', { name: 'Dữ liệu của tôi' }));
    const input = screen.getByLabelText('Nhập file', { selector: 'input' });
    const file = new File(['{"hello": 1}'], 'backup.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'File không phải bản sao lưu tiến độ của StudyVault.',
    );
  });

  it('quiz không có câu → trạng thái rỗng; không xem được → thông báo', () => {
    quizState = { data: { ...quiz, questions: [] }, isPending: false, isError: false, error: null };
    const { unmount } = renderQuiz();
    expect(screen.getByText('Quiz chưa có câu hỏi')).toBeInTheDocument();
    unmount();
  });
  it('Enter trên phương án chưa chọn (dùng bàn phím) là chọn nó, không bỏ qua câu', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    renderQuiz('?view=play');

    const option = screen.getByRole('radio', { name: /Năng lượng/ });
    option.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Câu 1/4')).toBeInTheDocument();
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chưa đúng. Đáp án đúng: A');
    // Câu đã chấm: phương án báo khoá
    expect(screen.getByRole('radio', { name: /Năng lượng/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    // Enter lần nữa (focus vẫn trên phương án) mới sang câu tiếp
    await user.keyboard('{Enter}');
    expect(screen.getByText('Câu 2/4')).toBeInTheDocument();
  });

  it('mở danh sách câu (bottom sheet) thì focus vào ô câu đang làm', async () => {
    // Màn hẹp: không media query nào khớp (lưới câu mở bằng hộp thoại, không phải cột phải)
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    onTestFinished(() => {
      window.matchMedia = original;
    });
    const user = userEvent.setup();
    seedSession(goto(buildSession(quiz, config(), 1, Date.now()), 2));
    renderQuiz('?view=play');

    expect(screen.getByText('Câu 3/4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Danh sách câu' }));
    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: /^Câu 3,/ }));
  });

  it('tải lại nền bị lỗi mà đã có dữ liệu thì vẫn giữ bài đang làm', () => {
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    quizState = { data: quiz, isPending: false, isError: true, error: new Error('offline') };
    renderQuiz('?view=play');
    expect(screen.getByText('Vật chất là gì?')).toBeInTheDocument();
  });

  it('không xem được quiz (not_found) → thông báo', () => {
    quizState = {
      data: undefined,
      isPending: false,
      isError: true,
      error: new ApiError('not_found'),
    };
    renderQuiz();
    expect(screen.getByText('Không mở được quiz')).toBeInTheDocument();
  });

  it('quiz bị sửa trong lúc làm (xoá câu đang đứng) thì đối chiếu lại phiên', () => {
    seedSession(goto(buildSession(quiz, config(), 1, Date.now()), 1)); // đang ở q2
    renderQuiz('?view=play');
    expect(screen.getByText('Ý thức là gì?')).toBeInTheDocument();

    act(() => {
      setQuizState({
        data: { ...quiz, questions: quiz.questions.filter((x) => x.id !== 'q2') },
        isPending: false,
        isError: false,
        error: null,
      });
    });
    expect(screen.getByText('Câu 2/3')).toBeInTheDocument();
    expect(screen.getByText('Chọn các hình thái ý thức xã hội')).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(sessionKey(ITEM)) ?? '{}') as {
      session: Session;
    };
    expect(saved.session.questionOrder).toEqual(['q1', 'q3', 'q4']);
  });
  it('đặt lại tuỳ chọn thì màn Thiết lập về mặc định của quiz ngay', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        wrong: {},
        prefs: {
          mode: 'exam',
          count: 20,
          timeMin: 30,
          shuffleQuestions: false,
          shuffleOptions: false,
        },
      }),
    );
    renderQuiz();
    expect(screen.getByRole('radio', { name: /Thi thử/ })).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('button', { name: 'Dữ liệu của tôi' }));
    await user.click(screen.getByRole('button', { name: 'Đặt lại tuỳ chọn' }));
    const confirm = screen.getByRole('dialog', { name: 'Đặt lại tuỳ chọn?' });
    await user.click(within(confirm).getByRole('button', { name: 'Đặt lại tuỳ chọn' }));

    expect(screen.getByRole('radio', { name: /Luyện tập/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('switch', { name: 'Trộn thứ tự câu hỏi' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
  it('giữ phím → ở luyện tập không chốt hàng loạt câu', () => {
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    renderQuiz('?view=play');
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true });
    expect(screen.getByText('Câu 2/4')).toBeInTheDocument();
  });
  it('L22: luyện tập ghi câu sai / bỏ câu đúng ngay khi chấm, chưa cần nộp bài', async () => {
    const user = userEvent.setup();
    seedPrefs({ wrong: { [ITEM]: ['q1'] } });
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    renderQuiz('?view=play');
    const savedWrong = () =>
      (
        JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}') as {
          wrong: Record<string, string[]>;
        }
      ).wrong[ITEM];

    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ })); // q1 đúng
    expect(savedWrong()).toBeUndefined();
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('radio', { name: /Một đồ vật/ })); // q2 sai
    expect(savedWrong()).toEqual(['q2']);
    // Bỏ qua câu trống: không tính là sai
    await user.click(screen.getByRole('button', { name: /Câu tiếp/ }));
    await user.click(screen.getByRole('button', { name: /Bỏ qua/ }));
    expect(savedWrong()).toEqual(['q2']);
    expect(urlParams().get('view')).toBe('play');
  });

  it('L22: xem trước (kho trong bộ nhớ) không ghi vào tiến độ thật', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    saveSession(storage, buildSession(quiz, config(), 1, Date.now()));
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <QuizPlayer
              quiz={quiz}
              itemId={ITEM}
              title="Xem trước"
              summary={null}
              isDraft
              backHref="/"
              storage={storage}
            />
          ),
        },
      ],
      { initialEntries: ['/?view=play'] },
    );
    render(
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('radio', { name: /Năng lượng/ })); // q1 sai
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
    const memory = JSON.parse(storage.getItem(PROGRESS_KEY) ?? '{}') as {
      wrong: Record<string, string[]>;
    };
    expect(memory.wrong[ITEM]).toEqual(['q1']);
  });

  it('L5: khoảng số câu chỉ hiện khi đúng một phần, đổi phần thì xoá khoảng', async () => {
    const user = userEvent.setup();
    seedPrefs();
    renderQuiz();
    const planned = () => screen.getByText('câu sẽ được làm').parentElement;

    // Tất cả phần: số câu đánh lại mỗi phần nên không cho lọc khoảng
    expect(screen.queryByRole('spinbutton', { name: 'Từ câu' })).not.toBeInTheDocument();
    expect(screen.getByText(/Chọn đúng một phần để lọc/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Chương 1/ }));
    await user.type(screen.getByRole('spinbutton', { name: 'Từ câu' }), '2');
    expect(planned()).toHaveTextContent('1 câu sẽ được làm');
    expect(screen.getByText('Để trống để lấy hết. Phần này có câu 1–2.')).toBeInTheDocument();

    // Chọn thêm Chương 2 = tất cả: khoảng bỏ, đủ 4 câu (không phải câu 2 của mỗi phần)
    await user.click(screen.getByRole('button', { name: /^Chương 2/ }));
    expect(screen.queryByRole('spinbutton', { name: 'Từ câu' })).not.toBeInTheDocument();
    expect(planned()).toHaveTextContent('4 câu sẽ được làm');

    await user.click(screen.getByRole('button', { name: /^Chương 2/ }));
    expect(screen.getByRole('spinbutton', { name: 'Từ câu' })).toHaveValue(null);
    expect(planned()).toHaveTextContent('2 câu sẽ được làm');
  });

  it('L10: câu cuối chỉ còn một nút nộp bài ở thanh dưới', () => {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = goto(s, 3);
    seedSession(s);
    renderQuiz('?view=play');
    expect(screen.getByText('Câu 4/4')).toBeInTheDocument();
    // Thanh trên (từ 640px) + nút chính; không còn nút nộp phụ của màn hẹp
    expect(screen.getAllByRole('button', { name: /Nộp bài/ })).toHaveLength(2);
  });

  it('L10: luyện tập câu cuối đã chấm: nút chính là Kết thúc, không kèm nút kết thúc phụ', () => {
    let s = buildSession(quiz, config(), 1, Date.now());
    s = nextQuestion(nextQuestion(nextQuestion(s))); // bỏ qua q1–q3, đang ở q4
    s = select(s, quiz.questions[3]!, 'a');
    seedSession(s);
    renderQuiz('?view=play');
    expect(screen.getByText('Câu 4/4')).toBeInTheDocument();
    // Thanh trên (từ 640px) + nút chính, cùng tên "Kết thúc" như trang cũ; không còn nút phụ
    expect(screen.getAllByRole('button', { name: /Kết thúc/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Nộp bài/ })).not.toBeInTheDocument();
  });

  it('L19: gõ số rồi Enter ngay thì tới đúng câu; số có ở nhiều phần thì Enter lần nữa sang phần sau', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    onTestFinished(() => scrollTo.mockRestore());
    renderQuiz('?view=bank');
    const input = screen.getByRole('searchbox', { name: 'Tìm câu hỏi' });

    act(() => {
      input.focus();
      fireEvent.change(input, { target: { value: '2' } });
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-q2'));
    expect(scrollTo).toHaveBeenCalled();

    act(() => {
      input.focus();
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-q4'));

    act(() => {
      input.focus();
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-q2'));
  });

  it('L19: câu đích nằm ngoài đợt đã vẽ thì vẽ thêm rồi mới nhảy', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    onTestFinished(() => scrollTo.mockRestore());
    const questions = ['s1', 's2'].flatMap((sec) =>
      Array.from({ length: 40 }, (_, i) =>
        q({
          id: `${sec}-${i + 1}`,
          section_id: sec,
          number: i + 1,
          sort_order: i + 1,
          stem_md: `Sự kiện năm 1945 thứ ${i + 1}`,
        }),
      ),
    );
    quizState = {
      data: { ...quiz, questions, question_count: questions.length },
      isPending: false,
      isError: false,
      error: null,
    };
    renderQuiz('?view=bank');
    const input = screen.getByRole('searchbox', { name: 'Tìm câu hỏi' });

    act(() => {
      input.focus();
      fireEvent.change(input, { target: { value: '1' } });
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-s1-1'));
    // Câu 1 của phần 2 đứng thứ 41 trong danh sách lọc (đợt đầu chỉ vẽ 30)
    expect(document.getElementById('bank-q-s2-1')).toBeNull();
    act(() => {
      input.focus();
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-s2-1'));
  });
});

describe('showExplanationInExam', () => {
  function finishedSession(mode: 'practice' | 'exam', sectionIds: string[] = []) {
    let s = buildSession(quiz, config({ mode, sectionIds }), 1, Date.now());
    s = answer(s, 'q1', 'b'); // sai (nếu có trong phiên)
    return finish(s, Date.now());
  }

  it('tắt (mặc định): xem lại bài thi thử không hiện giải thích, có dòng báo', () => {
    seedSession(finishedSession('exam'));
    renderQuiz('?view=review');
    expect(screen.getByText('Vật chất là gì?')).toBeInTheDocument();
    expect(screen.getAllByText('Bạn chọn').length).toBeGreaterThan(0);
    expect(screen.queryByText('Theo định nghĩa của Lênin.')).not.toBeInTheDocument();
    expect(screen.queryByText('Ý thức phản ánh hiện thực khách quan.')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Giải thích' })).not.toBeInTheDocument();
    expect(screen.getByTestId('quiz-explanations-hidden')).toHaveTextContent(
      'Người soạn đã tắt giải thích khi xem lại bài thi thử',
    );
    // Dòng báo không chỉ đường sang Kho đáp án để vòng qua cài đặt.
    expect(screen.getByTestId('quiz-explanations-hidden')).not.toHaveTextContent(/Kho đáp án/);
  });

  it('bật: xem lại bài thi thử hiện giải thích, không có dòng báo', () => {
    quizState = {
      ...quizState,
      data: { ...quiz, settings: { ...DEFAULT_QUIZ_SETTINGS, showExplanationInExam: true } },
    };
    seedSession(finishedSession('exam'));
    renderQuiz('?view=review');
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
    expect(screen.getByText('Ý thức phản ánh hiện thực khách quan.')).toBeInTheDocument();
    expect(screen.queryByTestId('quiz-explanations-hidden')).not.toBeInTheDocument();
  });

  it('luyện tập: xem lại luôn hiện giải thích dù cài đặt tắt', () => {
    seedSession(finishedSession('practice'));
    renderQuiz('?view=review');
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
    expect(screen.queryByTestId('quiz-explanations-hidden')).not.toBeInTheDocument();
  });

  it('luyện tập: giải thích hiện ngay sau khi chọn dù cài đặt tắt', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config({ sectionIds: ['s1'], shuffleQuestions: false }), 1));
    renderQuiz('?view=play');
    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ }));
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
  });

  it('thi thử đang làm: không hiện giải thích', async () => {
    const user = userEvent.setup();
    quizState = {
      ...quizState,
      data: { ...quiz, settings: { ...DEFAULT_QUIZ_SETTINGS, showExplanationInExam: true } },
    };
    seedSession(
      buildSession(quiz, config({ mode: 'exam', sectionIds: ['s1'], shuffleQuestions: false }), 1),
    );
    renderQuiz('?view=play');
    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ }));
    expect(screen.queryByText('Theo định nghĩa của Lênin.')).not.toBeInTheDocument();
  });

  it('phiên không có câu nào có giải thích: không hiện dòng báo', () => {
    seedSession(finishedSession('exam', ['s2']));
    renderQuiz('?view=review');
    expect(screen.getByText('Chọn các hình thái ý thức xã hội')).toBeInTheDocument();
    expect(screen.queryByTestId('quiz-explanations-hidden')).not.toBeInTheDocument();
  });
});

describe('Kho đáp án khi đang thi thử dở', () => {
  it('khoá kho, nút Tiếp tục về màn làm bài', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config({ mode: 'exam' }), 1, Date.now()));
    renderQuiz('?view=bank');
    expect(screen.getByRole('heading', { name: 'Đang thi thử dở' })).toBeInTheDocument();
    // Lời hướng dẫn gọi đúng tên nút bỏ bài ở màn Thiết lập (quiz.resume.discard).
    expect(screen.getByText(/bấm Làm từ đầu/)).toBeInTheDocument();
    expect(screen.queryByRole('searchbox', { name: 'Tìm câu hỏi' })).not.toBeInTheDocument();
    expect(screen.queryByText('Theo định nghĩa của Lênin.')).not.toBeInTheDocument();
    expect(screen.queryByText('Phạm trù triết học')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
  });

  it('Ctrl K ở màn Thiết lập khi thi thử dở cũng chỉ thấy kho bị khoá', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config({ mode: 'exam' }), 1, Date.now()));
    renderQuiz('?view=setup');
    await user.keyboard('{Control>}k{/Control}');
    expect(urlParams().get('view')).toBe('bank');
    expect(screen.getByRole('heading', { name: 'Đang thi thử dở' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thiết lập' }));
    await waitFor(() => expect(urlParams().get('view')).toBe('setup'));
  });

  it('luyện tập dở hoặc thi thử đã nộp: kho mở bình thường', () => {
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    const { unmount } = renderQuiz('?view=bank');
    expect(screen.getByRole('searchbox', { name: 'Tìm câu hỏi' })).toBeInTheDocument();
    unmount();

    seedSession(finish(buildSession(quiz, config({ mode: 'exam' }), 1, Date.now()), Date.now()));
    renderQuiz('?view=bank');
    expect(screen.getByRole('searchbox', { name: 'Tìm câu hỏi' })).toBeInTheDocument();
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
  });
});
