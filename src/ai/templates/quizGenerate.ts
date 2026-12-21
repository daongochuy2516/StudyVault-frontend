// Mẫu `quiz-generate`: soạn câu hỏi mới từ tài liệu học chưa có câu hỏi (08 §4.3).
import { SVQF_VERSION } from '../../formats';
import { MAX_COUNT, batchSizeOption, exampleOutput, languageOption, renderSpec } from './common';
import { choiceText, fillTemplate, resolveOptions } from './options';
import type { OptionValue, PromptTemplate, TemplateOption } from './types';

const options: readonly TemplateOption[] = [
  {
    key: 'count',
    kind: 'number',
    label: 'Số câu',
    default: 40,
    min: 1,
    max: MAX_COUNT,
    step: 5,
  },
  {
    key: 'difficultyMix',
    kind: 'select',
    label: 'Độ khó',
    default: 'balanced',
    choices: [
      { value: 'balanced', label: 'Cân bằng', text: '30% dễ, 50% vừa, 20% khó' },
      { value: 'easy', label: 'Dễ là chính', text: '50% dễ, 40% vừa, 10% khó' },
      { value: 'hard', label: 'Khó là chính', text: '10% dễ, 40% vừa, 50% khó' },
    ],
  },
  {
    key: 'types',
    kind: 'select',
    label: 'Loại câu',
    default: 'single',
    choices: [
      { value: 'single', label: 'Chỉ một đáp án', text: 'chỉ "single" (một đáp án đúng)' },
      {
        value: 'multiple',
        label: 'Có câu nhiều đáp án',
        text: 'chủ yếu "single", khoảng 20% "multiple" (nhiều đáp án đúng)',
      },
      {
        value: 'true_false',
        label: 'Có câu Đúng/Sai',
        text: 'chủ yếu "single", khoảng 20% "true_false"',
      },
      {
        value: 'mixed',
        label: 'Trộn cả ba',
        text: 'khoảng 60% "single", 20% "multiple", 20% "true_false"',
      },
      {
        value: 'short_text',
        label: 'Có câu điền đáp án ngắn',
        text: 'chủ yếu "single", khoảng 20% "short_text" (người học gõ đáp án: chỉ hỏi điều có MỘT đáp án ngắn, rõ ràng như thuật ngữ, tên, con số; "answer" là mảng mọi cách viết đúng được chấp nhận, ví dụ ["8", "tám"]; không có "options")',
      },
    ],
  },
  {
    key: 'focus',
    kind: 'text',
    label: 'Tập trung vào',
    hint: 'Để trống thì hỏi đều toàn bộ tài liệu.',
    placeholder: 'Ví dụ: chương 2, các định nghĩa',
    default: '',
    maxLength: 300,
  },
  {
    key: 'withExplanation',
    kind: 'boolean',
    label: 'Có giải thích',
    default: true,
  },
  languageOption,
  batchSizeOption,
];

const BODY = `Bạn là giảng viên ra đề cho web học tập StudyVault. Tôi đính kèm tài liệu học.

NHIỆM VỤ: Soạn {{count}} câu hỏi trắc nghiệm kiểm tra hiểu biết về tài liệu.
- Viết đề, phương án và giải thích bằng {{languageName}} (kể cả khi tài liệu viết bằng ngôn ngữ khác).
- Chỉ hỏi những gì CÓ trong tài liệu. Ghi "source" là vị trí (trang/mục) chứa kiến thức đó.
- Phân bố độ khó: {{difficultyMix}}; ghi "difficulty" cho mọi câu. Loại câu: {{typesText}}. Tập trung: {{focus}}.
- Mỗi câu một ý; câu "single" / "multiple" có 4 phương án; phương án nhiễu hợp lý, cùng độ dài và văn phong
  với đáp án đúng; tránh "Tất cả đều đúng" trừ khi thật cần (nếu dùng thì bật lockOptions).
- Phân bố đáp án đúng đều giữa A/B/C/D, không dồn vào một chữ cái.
- Hình: chỉ dùng hình có sẵn trong tài liệu (ảnh "asset:", ghi trang trong danh sách ảnh cần tải lên) hoặc bảng /
  Mermaid tự vẽ khi thật cần.
- Giải thích: {{explanationText}}
- Chia phần theo chương/mục lớn của tài liệu, mỗi phần là một "section" ("key" lần lượt "p1", "p2"…).
  Trong mỗi phần, "n" đánh số liên tục từ 1.

{{SPEC_SVQF}}`;

const EXPLANATION_TEXT = {
  yes: 'mỗi câu có "explanation" ngắn (1–3 câu) nêu vì sao đáp án đúng, dựa trên tài liệu.',
  no: 'không cần "explanation".',
};

const FOCUS_ALL = 'toàn bộ nội dung tài liệu, số câu mỗi phần tương xứng độ dài phần đó';

const EXAMPLE = {
  format: 'studyvault.quiz',
  version: SVQF_VERSION,
  title: 'Nhập môn tin học · Chương 1',
  language: 'vi',
  sections: [
    {
      key: 'p1',
      title: 'Chương 1. Biểu diễn thông tin',
      questions: [
        {
          n: 1,
          stem: 'Số $45_{10}$ biểu diễn trong hệ nhị phân là?',
          options: ['$101011_2$', '$101101_2$', '$110101_2$', '$100111_2$'],
          answer: 'B',
          explanation: '$45 = 32 + 8 + 4 + 1$ nên $45_{10} = 101101_2$.',
          difficulty: 1,
          source: 'Mục 1.2',
        },
        {
          n: 2,
          type: 'multiple',
          stem: 'Những đơn vị nào dùng để đo dung lượng bộ nhớ?',
          options: ['Byte', 'Hertz', 'Kilobyte', 'Pixel'],
          answer: ['A', 'C'],
          explanation: 'Byte và các bội số của nó (KB, MB…) đo dung lượng; Hertz đo tần số.',
          difficulty: 2,
          source: 'Mục 1.3',
        },
        {
          n: 3,
          type: 'true_false',
          stem: '1 byte gồm 8 bit.',
          answer: true,
          explanation: 'Theo quy ước, 1 byte = 8 bit.',
          difficulty: 1,
          source: 'Mục 1.3',
        },
        {
          n: 4,
          stem: 'Lưu đồ sau in ra gì khi nhập $n = 3$?\n\n```mermaid\nflowchart TD\n  A([Bắt đầu]) --> B[/Nhập n/]\n  B --> C["S = 0, i = 1"]\n  C --> D{"i <= n?"}\n  D -- Đúng --> E["S = S + i, i = i + 1"]\n  E --> D\n  D -- Sai --> F[/In S/]\n  F --> G([Kết thúc])\n```',
          options: ['3', '6', '10', '4'],
          answer: 'B',
          explanation: 'Vòng lặp cộng $i$ từ 1 đến 3: $S = 1 + 2 + 3 = 6$.',
          difficulty: 2,
          source: 'Mục 1.4',
        },
        {
          n: 5,
          type: 'short_text',
          stem: 'Hệ đếm dùng hai ký số 0 và 1 gọi là hệ gì?',
          answer: ['nhị phân', 'hệ nhị phân', 'cơ số 2'],
          explanation: 'Hệ nhị phân (cơ số 2) chỉ dùng hai ký số 0 và 1.',
          difficulty: 1,
          source: 'Mục 1.1',
        },
      ],
    },
  ],
};

/** Giá trị cho mọi chỗ trống `{{…}}` của BODY. */
function vars(opts?: Record<string, unknown>): Record<string, OptionValue> {
  const values = resolveOptions(options, opts);
  const focus = String(values.focus);
  return {
    count: values.count ?? 40,
    difficultyMix: choiceText(options, values, 'difficultyMix'),
    typesText: choiceText(options, values, 'types'),
    languageName: choiceText(options, values, 'language'),
    focus: focus === '' ? FOCUS_ALL : focus,
    explanationText: values.withExplanation ? EXPLANATION_TEXT.yes : EXPLANATION_TEXT.no,
    SPEC_SVQF: renderSpec(values),
  };
}

export const quizGenerate: PromptTemplate = {
  id: 'quiz-generate',
  version: 5,
  output: 'svqf',
  outputVersion: SVQF_VERSION,
  title: 'Soạn câu hỏi mới',
  description:
    'Tài liệu là bài giảng, giáo trình hoặc tóm tắt, chưa có câu hỏi. AI soạn câu hỏi mới chỉ dựa trên nội dung tài liệu.',
  attachHint: 'Đính kèm bài giảng, slide hoặc giáo trình (PDF, Word, ảnh).',
  options,
  body: BODY,
  vars,
  render: (opts, body) => fillTemplate(body ?? BODY, vars(opts)),
  example: exampleOutput(EXAMPLE),
};
