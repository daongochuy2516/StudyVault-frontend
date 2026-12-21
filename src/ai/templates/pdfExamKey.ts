// Mẫu `pdf-exam-key`: AI đọc file PDF của một đề thi và lập bảng đáp án SVAF (D-53, 08 §4.8). Web hiện
// nguyên file PDF làm đề, phiếu trả lời theo số câu; đáp án chấm ở server, không gửi cho người thi.
import { SVAF_VERSION } from '../../formats';
import { exampleOutput, keyBatchSizeOption, renderKeySpec } from './common';
import { choiceText, fillTemplate, resolveOptions } from './options';
import type { OptionValue, PromptTemplate, TemplateOption } from './types';

const options: readonly TemplateOption[] = [
  {
    key: 'answerSource',
    kind: 'select',
    label: 'Đáp án',
    default: 'document',
    choices: [
      {
        value: 'document',
        label: 'Lấy từ đề / bảng đáp án',
        text: 'lấy đúng đáp án có trong file (bảng đáp án cuối đề, trang lời giải) hoặc trong bảng đáp án đính kèm riêng (ví dụ ảnh chụp), kể cả khi bạn nghĩ đáp án đó sai (khi đó ghi "confidence": "low" và "note" nêu lý do). Câu không có đáp án: tự giải cẩn thận, ghi "confidence": "low" và "note": "Đáp án do AI giải".',
      },
      {
        value: 'solve',
        label: 'Tự giải cả đề',
        text: 'đề không có đáp án: tự giải cẩn thận từng câu. Câu không chắc chắn (đề có vẻ sai, nhiều đáp án hợp lý, chữ mờ) ghi "confidence": "low" và "note" nêu lý do.',
      },
    ],
  },
  {
    key: 'withExplanation',
    kind: 'select',
    label: 'Lời giải',
    default: 'none',
    choices: [
      {
        value: 'none',
        label: 'Không',
        text: 'không cần; bỏ trường "explanation".',
      },
      {
        value: 'short',
        label: 'Ngắn',
        text: 'mỗi câu một "explanation" ngắn (1–3 câu) nêu vì sao đáp án đúng; file có lời giải thì dựa trên lời giải đó.',
      },
      {
        value: 'full',
        label: 'Từng bước',
        text: 'mỗi câu một "explanation" giải từng bước, đủ để học sinh tự làm lại; file có lời giải thì dựa trên lời giải đó.',
      },
    ],
  },
  {
    key: 'language',
    kind: 'select',
    label: 'Ngôn ngữ của đề',
    hint: 'Ghi vào trường "language"; lời giải viết bằng ngôn ngữ này.',
    default: 'vi',
    choices: [
      { value: 'vi', label: 'Tiếng Việt', text: 'tiếng Việt' },
      { value: 'en', label: 'Tiếng Anh', text: 'tiếng Anh' },
    ],
  },
  keyBatchSizeOption,
];

const BODY = `Bạn là trợ lý nhập liệu cho web học tập StudyVault. Tôi đính kèm file PDF của một đề thi (có thể kèm
bảng đáp án riêng, ví dụ ảnh chụp).

NHIỆM VỤ: Lập bảng đáp án SVAF cho đề này. Web hiện nguyên file PDF làm đề và phiếu trả lời theo số câu, nên
KHÔNG chép đề hay nội dung phương án.
- Đọc hết mọi trang trước khi làm. Đếm đủ mọi câu theo đúng các phần in trên đề (Phần I, Phần II…); "count" của
  mỗi phần là số câu đề in cho phần đó, mỗi ý a), b)… của câu đúng / sai tính là một câu.
- Đáp án: {{answerSourceText}}
- Lời giải: {{explanationText}}
- Ghi "page" cho mọi câu (trang của file PDF chứa câu đó) và "pages" là tổng số trang của file. Trang có bảng đáp
  án hoặc lời giải ghi vào "answerPages".

{{SPEC_SVAF}}

Trước khi trả lời, tự kiểm tra: số câu của mỗi phần bằng số câu in trên đề; mọi chữ cái đáp án nằm trong số
phương án của câu; không chép đề hay phương án.`;

const EXAMPLE = {
  format: 'studyvault.answerkey',
  version: SVAF_VERSION,
  title: 'Đề thi thử THPT · Toán · Mã đề 101',
  language: 'vi',
  examCode: '101',
  pages: 4,
  sections: [
    {
      key: 'p1',
      title: 'Phần I. Trắc nghiệm nhiều phương án',
      options: 4,
      count: 3,
      questions: [
        { n: 1, answer: 'B', page: 1 },
        { n: 2, answer: 'D', page: 1, explanation: '$\\int_0^1 2x\\,dx = 1$.' },
        { n: 3, type: 'multiple', options: 5, answer: ['A', 'C'], page: 1 },
      ],
    },
    {
      key: 'p2',
      title: 'Phần II. Trắc nghiệm đúng sai',
      type: 'true_false',
      count: 2,
      questions: [
        { n: 1, label: '1a', answer: true, page: 3 },
        { n: 2, label: '1b', answer: false, page: 3 },
      ],
    },
    {
      key: 'p3',
      title: 'Phần III. Trả lời ngắn',
      type: 'short_text',
      count: 2,
      questions: [
        { n: 1, answer: ['0,5', '0.5'], page: 4 },
        { n: 2, answer: ['12'], page: 4, confidence: 'low', note: 'Bảng đáp án bị mờ ở câu này.' },
      ],
    },
  ],
};

/** Giá trị cho mọi chỗ trống `{{…}}` của BODY. */
function vars(opts?: Record<string, unknown>): Record<string, OptionValue> {
  const values = resolveOptions(options, opts);
  return {
    answerSourceText: choiceText(options, values, 'answerSource'),
    explanationText: choiceText(options, values, 'withExplanation'),
    SPEC_SVAF: renderKeySpec(values),
  };
}

export const pdfExamKey: PromptTemplate = {
  id: 'pdf-exam-key',
  version: 1,
  output: 'svaf',
  outputVersion: SVAF_VERSION,
  title: 'Bảng đáp án cho đề PDF',
  description:
    'Có đề thi dạng PDF (có hoặc không có đáp án). AI chỉ lập bảng đáp án theo số câu; người học làm bài trên chính file PDF, web chấm ở máy chủ.',
  attachHint: 'Đính kèm file PDF của đề (và bảng đáp án nếu có, có thể là ảnh riêng).',
  options,
  body: BODY,
  vars,
  render: (opts, body) => fillTemplate(body ?? BODY, vars(opts)),
  example: exampleOutput(EXAMPLE),
};
