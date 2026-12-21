// Mẫu `lesson-convert`: chuyển tài liệu (slide, giáo trình, ghi chép) thành bài học SVLF (08 §4.5).
import { SVLF_VERSION } from '../../formats';
import { lessonExampleOutput, lessonLanguageOption, renderLessonSpec } from './common';
import { choiceText, fillTemplate, resolveOptions } from './options';
import type { OptionValue, PromptTemplate, TemplateOption } from './types';

/** Độ dài khi phong cách là "giữ sát tài liệu": tuỳ chọn `length` không áp dụng (chép thì không rút / thêm). */
export const FAITHFUL_LENGTH_TEXT =
  'như tài liệu gốc (phong cách giữ sát tài liệu không rút gọn, không thêm ý).';

const options: readonly TemplateOption[] = [
  {
    key: 'style',
    kind: 'select',
    label: 'Phong cách',
    default: 'faithful',
    choices: [
      {
        value: 'faithful',
        label: 'Giữ sát tài liệu',
        text: 'giữ sát tài liệu. Chép TRUNG THÀNH nội dung, giữ thứ tự và câu chữ của tài liệu; chỉ đổi cách trình bày sang Markdown (heading, danh sách, bảng, công thức, code). Chỉ sửa lỗi hiển thị rõ ràng do chuyển đổi PDF (vỡ dòng, khoảng trắng thừa, dấu tiếng Việt bị tách, gạch nối cuối dòng). Không sửa chính tả, dấu câu hay kiểu dấu ngoặc kép của tài liệu (giữ " hay “ ” như bản gốc); không viết lại câu, không tóm tắt, không thêm ý. Bỏ phần lặp lại ở mỗi trang (đầu trang, chân trang, số trang).',
      },
      {
        value: 'summary',
        label: 'Tóm tắt ôn thi',
        text: 'tóm tắt để ôn thi. Giữ định nghĩa, định lý, công thức, ý chính và ví dụ tiêu biểu; bỏ phần dẫn dắt, lặp lại. Cuối mỗi mục "## " có một callout "> [!IMPORTANT]" ghi các ý cần nhớ. Định nghĩa, công thức, số liệu chép đúng nguyên văn tài liệu.',
      },
      {
        value: 'explain',
        label: 'Giải thích kỹ',
        text: 'giải thích kỹ cho người mới học. Giữ đủ nội dung tài liệu, viết lại cho dễ hiểu, thêm ví dụ minh hoạ, giải thích từng bước công thức và thuật toán; mẹo dùng "> [!TIP]", lỗi hay gặp dùng "> [!WARNING]". Phần bạn thêm không được mâu thuẫn với tài liệu; kiến thức ngoài tài liệu đặt trong callout "> [!NOTE]" mở đầu bằng "Ngoài tài liệu:".',
      },
    ],
  },
  {
    key: 'length',
    kind: 'select',
    label: 'Độ dài',
    hint: 'Không áp dụng khi chọn "Giữ sát tài liệu".',
    default: 'auto',
    choices: [
      { value: 'auto', label: 'Tự chọn', text: 'tuỳ nội dung, theo phong cách ở trên.' },
      {
        value: 'short',
        label: 'Ngắn gọn',
        text: 'ngắn gọn: ưu tiên gạch đầu dòng và bảng, mỗi mục "## " đọc trong khoảng 1–2 phút.',
      },
      {
        value: 'long',
        label: 'Chi tiết',
        text: 'chi tiết: mỗi ý có giải thích đầy đủ, thêm ví dụ khi tài liệu có.',
      },
    ],
  },
  {
    key: 'withSelfCheck',
    kind: 'boolean',
    label: 'Thêm câu hỏi tự kiểm tra',
    hint: 'Cuối mỗi mục chính có 2–4 câu hỏi, đáp án giấu trong khối gập.',
    default: false,
  },
  {
    key: 'withQuiz',
    kind: 'boolean',
    label: 'Câu hỏi kiểm tra cuối mỗi mục',
    hint: 'Cuối mỗi mục chính có 1–3 câu trắc nghiệm người học chọn đáp án ngay trong bài (khối :::quiz); web chấm và hiện giải thích.',
    default: false,
  },
  lessonLanguageOption,
  {
    key: 'batchSize',
    kind: 'number',
    label: 'Số mục chính (##) mỗi lô',
    hint: 'Tài liệu dài thì Claude chia nhiều lô; gõ "tiếp" để lấy lô sau.',
    default: 5,
    min: 1,
    max: 30,
    step: 1,
  },
];

const SELF_CHECK_ON =
  'cuối mỗi mục "## " thêm mục con "### Tự kiểm tra" gồm 2–4 câu hỏi ngắn về nội dung mục đó, đánh số "1. ", "2. "…; đáp án mỗi câu đặt trong khối gập <details> với <summary>Xem đáp án</summary>. Mục con này là phần cuối cùng của mục "## ": đặt sau callout ý cần nhớ (nếu có) và sau mọi mục con khác. Câu hỏi và đáp án chỉ dựa trên tài liệu.';
const SELF_CHECK_OFF = 'không thêm câu hỏi tự kiểm tra.';

/** Dòng "Câu hỏi nhúng" khi bật `withQuiz` (Claude Skill dùng lại khi người dùng xin "có câu hỏi kiểm tra"). */
export const QUIZ_ON = `cuối mỗi mục "## " thêm 1–3 câu hỏi nhúng ":::quiz" dạng viết thẳng (theo quy tắc "Câu hỏi nhúng" của đặc tả bên dưới), hỏi ý chính của mục đó: chủ yếu "single" với 3–4 phương án, phương án nhiễu hợp lý, đáp án đúng không dồn vào một chữ cái, mỗi câu có "explanation" ngắn. Đặt các khối sau callout ý cần nhớ (nếu có) và trước mục con "### Tự kiểm tra" (nếu có). Mục chỉ có vài dòng (lời nói đầu, giới thiệu) thì bỏ qua. Câu hỏi và đáp án chỉ dựa trên tài liệu. Trước khi trả lời kiểm lại từng khối: JSON hợp lệ, có dòng ":::" đóng, "answer" đúng phương án.`;
const QUIZ_OFF = 'không thêm khối ":::quiz".';

/**
 * Thêm vào câu "Ngôn ngữ" khi chọn dịch (vi / en) cùng phong cách giữ sát tài liệu: nói rõ dịch thắng
 * "giữ câu chữ", để Claude không phải tự chọn giữa hai câu lệnh mâu thuẫn.
 */
export const FAITHFUL_TRANSLATE_TEXT =
  'Tài liệu khác ngôn ngữ này thì dịch sát nghĩa từng câu thay cho việc giữ câu chữ; vẫn giữ thứ tự, cấu trúc và đủ nội dung, không tóm tắt, không thêm ý.';

function batchRule(n: number): string {
  return `Nếu bài dài hơn ${n} mục "## ": chia nhiều lô, mỗi lô tối đa ${n} mục "## "; câu trả lời đã dài thì dừng sớm hơn. Chỉ cắt lô ở đầu một mục "## " (một mục quá dài thì cắt ở đầu một mục "### ", lô sau không lặp lại heading "## " của mục đó).`;
}

const BODY = `Bạn là người biên soạn tài liệu cho web học tập StudyVault. Tôi đính kèm tài liệu nguồn.

NHIỆM VỤ: Viết một bài học theo định dạng SVLF bên dưới từ tài liệu này, dễ đọc trên điện thoại.
- Phong cách: {{styleText}}
- Độ dài: {{lengthText}}
- Ngôn ngữ: {{languageText}}
- Cấu trúc: mỗi chương / mục lớn của tài liệu là một "## ", mục nhỏ là "### ". Đoạn văn ngắn; liệt kê dùng
  gạch đầu dòng; so sánh nhiều tiêu chí dùng bảng; hình vẽ đơn giản (lưu đồ, sơ đồ khối, cây) vẽ lại bằng Mermaid.
- Tự kiểm tra: {{selfCheckText}}
- Câu hỏi nhúng: {{quizText}}
- "title" là tên tài liệu (chỉ chuyển một chương thì là tên chương); "summary" là một câu nói bài học gồm những gì;
  "tags" gồm 2–5 thẻ chủ đề.
- Ở mọi phong cách: giữ chính xác thuật ngữ, công thức, số liệu, tên riêng và code của tài liệu; không bịa nội dung,
  nguồn hay số liệu.

{{SPEC_SVLF}}

Trước khi trả lời, tự kiểm tra: không bỏ sót chương / mục nào của tài liệu; không có heading "# "; mọi khối code
có tên ngôn ngữ; mọi ảnh dùng "asset:" (không có URL).`;

const EXAMPLE = `---
format: studyvault.lesson
version: ${SVLF_VERSION}
title: Chương 2. Biểu diễn dữ liệu trong máy tính
summary: Hệ đếm, đổi cơ số và cách máy tính lưu số nguyên.
tags: [nhập môn tin học, hệ đếm]
---

## 2.1. Hệ đếm

Hệ đếm cơ số $b$ dùng $b$ ký số. Giá trị của số $d_{n-1} \\dots d_1 d_0$ là:

$$N = \\sum_{i=0}^{n-1} d_i \\cdot b^i$$

| Hệ | Cơ số | Ký số |
| --- | --- | --- |
| Nhị phân | 2 | 0, 1 |
| Thập phân | 10 | 0 – 9 |
| Thập lục phân | 16 | 0 – 9, A – F |

### Đổi từ hệ 10 sang hệ 2

Chia liên tiếp cho 2, ghi số dư, đọc các số dư từ dưới lên.

> [!TIP]
> Số chia hết cho 2 thì chữ số cuối trong hệ nhị phân là 0.

## 2.2. Lưu số nguyên

Máy tính lưu số nguyên có dấu bằng mã bù 2. Sơ đồ khối của bộ cộng:

![Hình 1: Sơ đồ bộ cộng 4 bit](asset:hinh-1.png)

\`\`\`c
int x = -5;   /* lưu dạng bù 2: 11111011 (8 bit) */
\`\`\``;

/** Giá trị cho mọi chỗ trống `{{…}}` của BODY. */
function vars(opts?: Record<string, unknown>): Record<string, OptionValue> {
  const values = resolveOptions(options, opts);
  return {
    styleText: choiceText(options, values, 'style'),
    lengthText:
      values.style === 'faithful' ? FAITHFUL_LENGTH_TEXT : choiceText(options, values, 'length'),
    languageText:
      values.style === 'faithful' && values.language !== 'source'
        ? `${choiceText(options, values, 'language')} ${FAITHFUL_TRANSLATE_TEXT}`
        : choiceText(options, values, 'language'),
    selfCheckText: values.withSelfCheck ? SELF_CHECK_ON : SELF_CHECK_OFF,
    quizText: values.withQuiz ? QUIZ_ON : QUIZ_OFF,
    SPEC_SVLF: renderLessonSpec(batchRule(Number(values.batchSize))),
  };
}

export const lessonConvert: PromptTemplate = {
  id: 'lesson-convert',
  version: 3,
  output: 'svlf',
  outputVersion: SVLF_VERSION,
  title: 'Chuyển tài liệu thành bài học',
  description:
    'Biến slide, giáo trình hay ghi chép thành một bài học dễ đọc trên điện thoại: giữ sát tài liệu, tóm tắt ôn thi, hoặc giải thích kỹ.',
  attachHint: 'Đính kèm file PDF, Word, slide hoặc ảnh chụp tài liệu.',
  options,
  body: BODY,
  vars,
  render: (opts, body) => fillTemplate(body ?? BODY, vars(opts)),
  example: lessonExampleOutput(EXAMPLE, [['hinh-1.png', 'Hình 2.3 "Bộ cộng 4 bit", tr. 14']]),
};
