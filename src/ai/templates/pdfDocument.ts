// Mẫu `pdf-document`: AI tạo một file PDF (tài liệu đọc, hoặc đề thi kèm bảng đáp án SVAF) từ tài liệu
// người dùng đưa (D-54, 08 §4.9). Web nhập file thành mục PDF để đọc, không parse; đề thi thì bảng đáp án
// đi qua trình nhập đề PDF (D-53). AI không tạo được file thì trả đúng dòng PDF_FALLBACK_LINE.
import { SVAF_VERSION } from '../../formats';
import { exampleOutput, renderKeySpec } from './common';
import { choiceText, fillTemplate, resolveOptions } from './options';
import { BATCH_END, PDF_FALLBACK_LINE, SPEC_PDF } from './specs';
import type { OptionValue, OptionValues, PromptTemplate, TemplateOption } from './types';

export { PDF_FALLBACK_LINE };

const options: readonly TemplateOption[] = [
  {
    key: 'kind',
    kind: 'select',
    label: 'Loại file',
    default: 'reading',
    choices: [
      {
        value: 'reading',
        label: 'Tài liệu để đọc',
        text: 'Tạo MỘT file PDF tài liệu đọc từ tài liệu đính kèm: tiêu đề, các mục đánh số "1.", "1.1.", bảng, công thức, hình rõ ràng.',
      },
      {
        value: 'exam',
        label: 'Đề thi kèm đáp án',
        text: 'Soạn một đề thi trắc nghiệm từ tài liệu đính kèm, xuất thành MỘT file PDF đề thi (không có đáp án), rồi gửi bảng đáp án SVAF của đề đó.',
      },
    ],
  },
  {
    key: 'style',
    kind: 'select',
    label: 'Cách viết',
    hint: 'Với đề thi: cách viết lời giải trong bảng đáp án.',
    default: 'faithful',
    choices: [
      {
        value: 'faithful',
        label: 'Giữ sát tài liệu',
        text: 'giữ sát tài liệu: giữ thứ tự và câu chữ, chỉ trình bày lại cho dễ đọc; không tóm tắt, không thêm ý.',
      },
      {
        value: 'summary',
        label: 'Tóm tắt ôn thi',
        text: 'tóm tắt để ôn thi: giữ định nghĩa, công thức, ý chính và ví dụ tiêu biểu; cuối mỗi mục có khung "Cần nhớ".',
      },
      {
        value: 'explain',
        label: 'Giải thích kỹ',
        text: 'giải thích kỹ cho người mới học: viết lại dễ hiểu, thêm ví dụ, giải thích từng bước; kiến thức ngoài tài liệu ghi rõ "Ngoài tài liệu".',
      },
    ],
  },
  {
    key: 'count',
    kind: 'number',
    label: 'Số câu của đề',
    hint: 'Chỉ dùng khi loại file là đề thi.',
    default: 20,
    min: 1,
    max: 200,
    step: 5,
  },
  {
    key: 'language',
    kind: 'select',
    label: 'Ngôn ngữ',
    default: 'vi',
    choices: [
      { value: 'vi', label: 'Tiếng Việt', text: 'viết bằng tiếng Việt có dấu.' },
      { value: 'en', label: 'Tiếng Anh', text: 'viết bằng tiếng Anh.' },
    ],
  },
];

const BODY = `Bạn là trợ lý soạn tài liệu cho web học tập StudyVault. Tôi đính kèm tài liệu học (PDF, Word, slide hoặc
ảnh chụp).

NHIỆM VỤ: {{kindText}}
- Ngôn ngữ: {{languageText}}
- Cách viết: {{styleText}}
- Chỉ dùng nội dung trong tài liệu đính kèm (trừ phần giải thích thêm khi cách viết cho phép).

{{SPEC_PDF}}`;

const FENCE = '```';
/** Dòng cuối của SPEC_SVAF; đề thi PDF còn có dòng "Đã tạo: …" trước khối JSON. */
const KEY_ONLY_LINE = `- Ngoài khối ${FENCE}json, danh sách ảnh và dòng trạng thái lô, không viết gì thêm.`;
const KEY_WITH_FILE_LINE = `- Ngoài file PDF, dòng "Đã tạo: …", khối ${FENCE}json, danh sách ảnh và dòng trạng thái lô, không viết gì thêm.`;

/** Đoạn thêm vào SPEC_PDF khi làm đề thi: luật của file đề, rồi đặc tả SVAF của bảng đáp án. */
function examKeyText(values: OptionValues): string {
  const spec = renderKeySpec({ language: values.language, batchSize: 200 }).replace(
    KEY_ONLY_LINE,
    KEY_WITH_FILE_LINE,
  );
  return `
- Đề thi: ${String(values.count)} câu trắc nghiệm, đánh số "Câu 1.", "Câu 2."…, phương án "A.", "B.", "C.", "D.". KHÔNG có
  đáp án hay lời giải ở bất kỳ đâu trong file PDF.
- Sau dòng "Đã tạo: …", gửi bảng đáp án của đề theo đặc tả SVAF dưới đây: "pages" là số trang của file vừa tạo,
  "page" của mỗi câu là trang thật trong file, không có "answerPages". Lời giải viết theo "Cách viết" ở trên.

${spec}`;
}

/** Ví dụ trả lời khi làm tài liệu đọc: chỉ có dòng báo đã tạo file và dòng trạng thái. */
export const PDF_READING_EXAMPLE = `Đã tạo: on-tap-chuong-1.pdf (12 trang)\n\n${BATCH_END}`;

const EXAM_KEY = {
  format: 'studyvault.answerkey',
  version: SVAF_VERSION,
  title: 'Đề kiểm tra · Chương 1. Biểu diễn thông tin',
  language: 'vi',
  pages: 2,
  sections: [
    {
      key: 'p1',
      title: 'Trắc nghiệm',
      count: 3,
      questions: [
        {
          n: 1,
          answer: 'B',
          page: 1,
          explanation: '$45 = 32 + 8 + 4 + 1$ nên $45_{10} = 101101_2$.',
        },
        { n: 2, answer: 'A', page: 1, explanation: '1 byte = 8 bit.' },
        { n: 3, answer: 'D', page: 2, explanation: 'Hertz đo tần số, không đo dung lượng.' },
      ],
    },
  ],
};

/** Ví dụ trả lời khi làm đề thi: dòng báo đã tạo file, bảng đáp án SVAF, dòng trạng thái. */
export const PDF_EXAM_EXAMPLE = `Đã tạo: de-kiem-tra-chuong-1.pdf (2 trang)\n\n${exampleOutput(EXAM_KEY)}`;

/** Giá trị cho mọi chỗ trống `{{…}}` của BODY. */
function vars(opts?: Record<string, unknown>): Record<string, OptionValue> {
  const values = resolveOptions(options, opts);
  const exam = values.kind === 'exam';
  return {
    kindText: choiceText(options, values, 'kind'),
    languageText: choiceText(options, values, 'language'),
    styleText: choiceText(options, values, 'style'),
    SPEC_PDF: fillTemplate(SPEC_PDF, { examKeyText: exam ? examKeyText(values) : '' }),
  };
}

export const pdfDocument: PromptTemplate = {
  id: 'pdf-document',
  version: 1,
  output: 'pdf',
  outputVersion: 1,
  title: 'Tạo file PDF',
  description: `AI tạo một file PDF từ tài liệu (tài liệu đọc, hoặc đề thi kèm bảng đáp án) để tải lên thành mục PDF. AI không tạo được file thì trả lời "${PDF_FALLBACK_LINE}"; khi đó dùng mẫu bài học.`,
  attachHint: 'Đính kèm tài liệu học (PDF, Word, slide, ảnh chụp).',
  options,
  body: BODY,
  vars,
  render: (opts, body) => fillTemplate(body ?? BODY, vars(opts)),
  example: PDF_EXAM_EXAMPLE,
};
