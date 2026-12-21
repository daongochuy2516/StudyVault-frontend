// Mẫu `quiz-extract`: chép trung thành câu hỏi có sẵn trong tài liệu (08 §4.2).
import { SVQF_VERSION } from '../../formats';
import { batchSizeOption, exampleOutput, languageOption, renderSpec } from './common';
import { choiceText, fillTemplate, resolveOptions } from './options';
import type { OptionValue, PromptTemplate, TemplateOption } from './types';

const options: readonly TemplateOption[] = [
  languageOption,
  batchSizeOption,
  {
    key: 'sectionRule',
    kind: 'select',
    label: 'Chia phần',
    default: 'keep',
    choices: [
      {
        value: 'keep',
        label: 'Giữ phần như tài liệu',
        text: 'giữ nguyên các phần như tài liệu (mỗi phần / bài tập lớn là một "section"). "key" theo THỨ TỰ phần trong cả tài liệu: phần thứ nhất "p1", phần thứ hai "p2"…, kể cả khi tôi chỉ nhờ chép một vài phần (chỉ chép phần thứ ba thì "key" vẫn là "p3"). "title" chép nguyên văn tiêu đề phần trong tài liệu; tiêu đề nằm trên hai dòng (ví dụ "PHẦN 1" rồi "Bài tập hỏi đáp Phần 1") thì nối bằng " – ".',
      },
      {
        value: 'single',
        label: 'Gộp thành một phần',
        text: 'gộp tất cả câu vào MỘT phần duy nhất ("key": "p1", "title" là tên tài liệu). Nếu số câu trong tài liệu bắt đầu lại từ 1 ở mỗi phần, đánh lại "n" liên tục từ 1 cho cả phần gộp (để "n" không trùng) và ghi số gốc vào "source", ví dụ "Phần 2, câu 5".',
      },
      {
        value: 'chapter',
        label: 'Chia theo chương',
        text: 'mỗi chương của tài liệu là một phần ("key" lần lượt "c1", "c2"…, "title" là tên chương). Nếu trong một chương số câu bắt đầu lại từ 1 (chương gồm nhiều phần / đề), đánh lại "n" liên tục từ 1 trong chương (để "n" không trùng) và ghi số gốc vào "source", ví dụ "Phần 2, câu 5".',
      },
    ],
  },
  {
    key: 'answerSource',
    kind: 'select',
    label: 'Đáp án',
    default: 'document',
    choices: [
      {
        value: 'document',
        label: 'Lấy từ tài liệu',
        text: 'lấy đúng đáp án ghi trong tài liệu (in đậm, gạch chân, bảng đáp án cuối tài liệu…), kể cả khi bạn nghĩ đáp án đó sai (khi đó ghi "confidence": "low" và "note" nêu lý do). Câu tài liệu không ghi đáp án: điền phương án bạn cho là đúng nhất, ghi "confidence": "low" và "note": "Tài liệu không ghi đáp án".',
      },
      {
        value: 'solve',
        label: 'Tự giải câu thiếu đáp án',
        text: 'lấy đúng đáp án ghi trong tài liệu, kể cả khi bạn nghĩ đáp án đó sai (khi đó ghi "confidence": "low" và "note" nêu lý do). Câu tài liệu không ghi đáp án: tự giải cẩn thận, điền "answer", thêm "explanation" ngắn nêu lý do, ghi "confidence": "low" và "note": "Đáp án do AI giải".',
      },
    ],
  },
  {
    key: 'withExplanation',
    kind: 'select',
    label: 'Giải thích',
    default: 'none',
    choices: [
      {
        value: 'none',
        label: 'Không',
        text: 'không cần; chỉ ghi "explanation" khi tài liệu có sẵn lời giải.',
      },
      {
        value: 'short',
        label: 'Ngắn',
        text: 'mỗi câu thêm "explanation" ngắn (1–2 câu) nêu vì sao đáp án đúng; tài liệu có lời giải thì dùng lời giải đó.',
      },
    ],
  },
];

const BODY = `Bạn là trợ lý nhập liệu cho web học tập StudyVault. Tôi đính kèm tài liệu chứa câu hỏi trắc nghiệm.

NHIỆM VỤ: Chép lại TOÀN BỘ câu hỏi trong tài liệu sang định dạng SVQF bên dưới.
- Chép trung thành: giữ nguyên đề, phương án, thứ tự phương án và số câu như tài liệu (trừ khi cách chia phần
  bên dưới yêu cầu đánh lại số).
  Chỉ sửa lỗi hiển thị rõ ràng do chuyển đổi PDF (vỡ dòng, khoảng trắng thừa, dấu tiếng Việt bị tách).
  Không sửa chính tả, dấu câu hay kiểu dấu ngoặc kép của tài liệu (giữ " hay “ ” như bản gốc).
- Không bỏ sót câu nào, không thêm câu mới, không gộp câu.
- Chia phần: {{sectionRuleText}}
- Đáp án: {{answerSourceText}}
- Giải thích: {{explanationText}}
- Ghi "source" là trang chứa câu hỏi nếu tài liệu có số trang.
- Hình trong đề: chép đúng hình gốc thành ảnh "asset:" (kèm danh sách ảnh cần tải lên); chỉ vẽ lại bằng bảng /
  Mermaid khi chép lại được chính xác hoàn toàn.

{{SPEC_SVQF}}

Trước khi trả lời, tự kiểm tra: số câu đã chép bằng số câu trong tài liệu; mỗi câu đúng số phương án;
mọi đáp án nằm trong phạm vi phương án.`;

const EXAMPLE = {
  format: 'studyvault.quiz',
  version: SVQF_VERSION,
  title: 'Triết học Mác – Lênin · Đề cương ôn tập',
  language: 'vi',
  sections: [
    {
      key: 'p1',
      title: 'Phần 1. Chủ nghĩa duy vật biện chứng',
      questions: [
        {
          n: 1,
          stem: 'Hình thức tồn tại của vật chất là gì?',
          options: [
            'Không gian, thời gian',
            'Vận động, phát triển',
            'Nguyên nhân, kết quả',
            'Linh hồn, ý niệm',
          ],
          answer: 'A',
          source: 'tr. 3',
        },
        {
          n: 2,
          stem: 'Điều kiện ra đời của triết học?',
          options: ['Nguồn gốc nhận thức', 'Nguồn gốc xã hội', 'Cả A và B', 'Không có đáp án đúng'],
          answer: 'C',
          lockOptions: true,
          source: 'tr. 3',
        },
        {
          n: 3,
          stem: 'Phạm trù nào dùng để chỉ cái tồn tại khách quan, độc lập với ý thức?',
          options: ['Vật chất', 'Ý thức', 'Vận động', 'Không gian'],
          answer: 'A',
          confidence: 'low',
          note: 'Tài liệu không ghi đáp án',
        },
      ],
    },
  ],
};

/** Giá trị cho mọi chỗ trống `{{…}}` của BODY. */
function vars(opts?: Record<string, unknown>): Record<string, OptionValue> {
  const values = resolveOptions(options, opts);
  return {
    sectionRuleText: choiceText(options, values, 'sectionRule'),
    answerSourceText: choiceText(options, values, 'answerSource'),
    explanationText: choiceText(options, values, 'withExplanation'),
    SPEC_SVQF: renderSpec(values),
  };
}

export const quizExtract: PromptTemplate = {
  id: 'quiz-extract',
  version: 4,
  output: 'svqf',
  outputVersion: SVQF_VERSION,
  title: 'Trích câu hỏi có sẵn',
  description:
    'Tài liệu đã có câu hỏi trắc nghiệm (đề cương, ngân hàng câu hỏi), có hoặc không có đáp án. AI chép trung thành, không sáng tác.',
  attachHint: 'Đính kèm file PDF, Word hoặc ảnh chụp chứa câu hỏi.',
  options,
  body: BODY,
  vars,
  render: (opts, body) => fillTemplate(body ?? BODY, vars(opts)),
  example: exampleOutput(EXAMPLE),
};
