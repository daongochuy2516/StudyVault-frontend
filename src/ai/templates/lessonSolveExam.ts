// Mẫu `lesson-solve-exam`: giải chi tiết đề thi tự luận (kiểu `nmthck1`) thành bài học SVLF (08 §4.6).
import { SVLF_VERSION } from '../../formats';
import { lessonExampleOutput, lessonLanguageOption, renderLessonSpec } from './common';
import { choiceText, fillTemplate, resolveOptions } from './options';
import type { OptionValue, PromptTemplate, TemplateOption } from './types';

const options: readonly TemplateOption[] = [
  {
    key: 'detail',
    kind: 'select',
    label: 'Mức chi tiết',
    default: 'full',
    choices: [
      {
        value: 'full',
        label: 'Chi tiết từng bước',
        text: 'chi tiết từng bước: nêu kiến thức / công thức dùng, từng bước biến đổi hoặc lập luận, giải thích từng phần của code; người học tự đọc là hiểu.',
      },
      {
        value: 'brief',
        label: 'Ngắn gọn',
        text: 'ngắn gọn: chỉ các bước chính và kết quả, không giải thích kiến thức nền.',
      },
    ],
  },
  {
    key: 'hideSolution',
    kind: 'boolean',
    label: 'Giấu lời giải',
    hint: 'Lời giải nằm trong khối gập để người học tự làm trước.',
    default: false,
  },
  {
    key: 'layout',
    kind: 'select',
    label: 'Cách hiển thị',
    default: 'flow',
    choices: [
      {
        value: 'flow',
        label: 'Cuộn liền',
        text: 'cuộn liền một trang: KHÔNG ghi khoá "layout" trong front matter.',
      },
      {
        value: 'paged',
        label: 'Mỗi đề một trang',
        text: 'từng trang: ghi thêm dòng "layout: paged" vào front matter (ngay sau dòng "tags").',
      },
    ],
  },
  lessonLanguageOption,
  {
    key: 'batchSize',
    kind: 'number',
    label: 'Số câu mỗi lô',
    hint: 'Đề dài thì Claude chia nhiều lô; gõ "tiếp" để lấy lô sau.',
    default: 5,
    min: 1,
    max: 30,
    step: 1,
  },
];

const SOLUTION_OPEN =
  'Lời giải đặt ngay sau đề bài, mở đầu bằng dòng "**Lời giải.**", sau đó là ô "Đáp án cuối".';
const SOLUTION_HIDDEN =
  'Giấu lời giải: mọi thứ sau đề bài của câu (lời giải, code, lưu đồ, ô "Đáp án cuối", ghi chú "Chưa chắc chắn") nằm trong MỘT khối gập: dòng <details>, dòng <summary>Xem lời giải</summary>, một dòng trống, dòng "**Lời giải.**", một dòng trống, nội dung, một dòng trống, dòng </details>. Đề bài để ngoài khối gập.';

/**
 * Thêm vào câu "Ngôn ngữ" khi chọn dịch (vi / en): nói rõ dịch thắng "chép NGUYÊN VĂN đề", và các nhãn cố
 * định của bài (Câu N., Đề bài., Lời giải., Đáp án cuối:, Chưa chắc chắn:) giữ nguyên.
 */
export const EXAM_TRANSLATE_TEXT =
  'Đề khác ngôn ngữ này thì đề bài dịch sát nghĩa thay cho chép nguyên văn (giữ đủ ý, số câu, số điểm, số liệu, code; không tóm tắt). Các nhãn "### Câu N.", "**Đề bài.**", "**Lời giải.**", "**Đáp án cuối:**", "**Chưa chắc chắn:**" giữ nguyên đúng như trên, không dịch.';

function batchRule(n: number): string {
  return `Nếu tài liệu có hơn ${n} câu (đếm mọi đề): chia nhiều lô, mỗi lô tối đa ${n} câu; câu trả lời đã dài thì dừng sớm hơn. Chỉ cắt lô ở đầu một câu ("### "), không cắt giữa lời giải. Lô bắt đầu giữa một đề thì không lặp lại heading "## " của đề đó; lô bắt đầu ở đề mới thì mở thân bài bằng dòng "<!-- pagebreak -->" như bình thường.`;
}

const BODY = `Bạn là giảng viên giải đề cho web học tập StudyVault. Tài liệu đính kèm là đề thi / đề kiểm tra tự luận
(có thể gồm nhiều đề), KHÔNG có lời giải.

NHIỆM VỤ: Giải chi tiết TỪNG câu của mọi đề trong tài liệu, viết thành một bài học theo định dạng SVLF bên dưới.
- Cấu trúc: mỗi đề là một "## " (chép tên đề như tài liệu, ví dụ "## Đề thi mẫu số 1"; tài liệu chỉ có một đề vẫn
  dùng một "## " cho đề), mỗi câu là một "### " dạng "### Câu N. <yêu cầu tóm tắt trong vài chữ>". Giữa hai đề có
  một dòng "<!-- pagebreak -->" (ngay trước heading "## " của đề sau).
- Mỗi câu theo thứ tự: dòng "**Đề bài.** " rồi chép NGUYÊN VĂN đề của câu (kể cả số điểm nếu có; đề có bảng / hình thì
  chép bảng, hình dùng "asset:"); lời giải; cuối cùng là ô đáp án:
  > [!IMPORTANT]
  > **Đáp án cuối:** <kết quả ngắn gọn>
- Chép đề trung thành: giữ nguyên câu chữ và số câu như tài liệu. Chỉ sửa lỗi hiển thị rõ ràng do chuyển đổi PDF
  (vỡ dòng, khoảng trắng thừa, dấu tiếng Việt bị tách). Không sửa chính tả hay dấu câu của đề. Không bỏ sót câu nào.
- Lời giải: {{detailText}} Trình bày thành các bước đánh số "1. ", "2. "…; công thức dùng LaTeX.
- {{solutionText}}
- Câu có nhiều ý (a, b, c…): giải lần lượt từng ý, mỗi ý mở đầu bằng "**a)**", "**b)**"…; ô "Đáp án cuối" liệt kê
  kết quả từng ý.
- Đề yêu cầu viết chương trình: code đầy đủ, chạy được, đúng ngôn ngữ đề yêu cầu (đề không nói thì dùng ngôn ngữ
  của môn học), có chú thích ngắn. Đề yêu cầu lưu đồ / sơ đồ khối: vẽ bằng khối mermaid. Đề có câu trắc nghiệm:
  chép các phương án thành danh sách (mỗi phương án một dòng "- A. …"), giải ngắn, ô đáp án ghi chữ cái đúng.
- Kiểm tra lại trước khi ghi đáp án: thay số thử lại phép tính, chạy tay code với một ví dụ nhỏ.
- Câu bạn KHÔNG chắc (đề mờ hoặc mất chữ, đề có thể sai, thiếu dữ kiện, có nhiều cách hiểu): vẫn giải theo cách hiểu
  hợp lý nhất và nêu rõ giả thiết, rồi thêm ngay sau ô "Đáp án cuối":
  > [!WARNING]
  > **Chưa chắc chắn:** <vì sao, người soạn cần kiểm tra gì>
  Câu chắc chắn thì không ghi.
- Hiển thị: {{layoutText}}
- Ngôn ngữ: {{languageText}}
- "title" dạng "Lời giải <tên đề / môn học>"; "summary" là một câu nói bài gồm bao nhiêu đề, bao nhiêu câu;
  "tags" gồm 2–5 thẻ (tên môn, "đề thi"…).

{{SPEC_SVLF}}

Trước khi trả lời, tự kiểm tra: số câu đã giải bằng số câu trong đề; câu nào cũng có ô "Đáp án cuối"; không có
heading "# "; mọi khối code có tên ngôn ngữ.`;

const EXAMPLE = `---
format: studyvault.lesson
version: ${SVLF_VERSION}
title: Lời giải đề thi mẫu · Nhập môn tin học
summary: Lời giải chi tiết 2 đề, 3 câu, có lưu đồ và code C.
tags: [nhập môn tin học, đề thi]
---

## Đề thi mẫu số 1

### Câu 1. Đổi hệ cơ số

**Đề bài.** (2 điểm) Đổi số $45_{10}$ sang hệ nhị phân.

**Lời giải.**

1. Tách 45 thành tổng các lũy thừa của 2: $45 = 32 + 8 + 4 + 1$.
2. Đánh dấu bit 1 tại các vị trí $2^5, 2^3, 2^2, 2^0$:

$$45 = 1 \\cdot 2^5 + 0 \\cdot 2^4 + 1 \\cdot 2^3 + 1 \\cdot 2^2 + 0 \\cdot 2^1 + 1 \\cdot 2^0$$

> [!IMPORTANT]
> **Đáp án cuối:** $45_{10} = 101101_2$

### Câu 2. Lưu đồ tính tổng

**Đề bài.** (3 điểm) Vẽ lưu đồ và viết hàm C tính $S = 1 + 2 + \\dots + n$.

**Lời giải.**

1. Khởi tạo $S = 0$, $i = 1$; lặp khi $i \\le n$: cộng $i$ vào $S$ rồi tăng $i$.
2. Lưu đồ:

\`\`\`mermaid
flowchart TD
  A([Bắt đầu]) --> B[/Nhập n/]
  B --> C[S = 0, i = 1]
  C --> D{"i <= n?"}
  D -- Đúng --> E[S = S + i; i = i + 1] --> D
  D -- Sai --> F[/In S/] --> G([Kết thúc])
\`\`\`

3. Hàm C:

\`\`\`c
int sum(int n) {
    int s = 0;
    for (int i = 1; i <= n; i++) s += i; /* cộng dồn */
    return s;
}
\`\`\`

> [!IMPORTANT]
> **Đáp án cuối:** hàm \`sum\` ở trên; với $n = 5$ thì $S = 15$.

<!-- pagebreak -->

## Đề thi mẫu số 2

### Câu 1. Dung lượng lưu trữ

**Đề bài.** (2 điểm) Một ảnh 1000 × 800 điểm ảnh, mỗi điểm 3 byte. Tính dung lượng ảnh theo MB.

**Lời giải.**

1. Số byte: $1000 \\cdot 800 \\cdot 3 = 2\\,400\\,000$ byte.
2. Đổi theo $1\\ \\text{MB} = 10^6$ byte: $2{,}4$ MB.

> [!IMPORTANT]
> **Đáp án cuối:** $2{,}4$ MB (khoảng $2{,}29$ MiB nếu tính $1\\ \\text{MB} = 2^{20}$ byte).

> [!WARNING]
> **Chưa chắc chắn:** đề không nói 1 MB là $10^6$ hay $2^{20}$ byte; cần đối chiếu quy ước của môn học.`;

/** Giá trị cho mọi chỗ trống `{{…}}` của BODY. */
function vars(opts?: Record<string, unknown>): Record<string, OptionValue> {
  const values = resolveOptions(options, opts);
  return {
    detailText: choiceText(options, values, 'detail'),
    solutionText: values.hideSolution ? SOLUTION_HIDDEN : SOLUTION_OPEN,
    layoutText: choiceText(options, values, 'layout'),
    languageText:
      values.language === 'source'
        ? choiceText(options, values, 'language')
        : `${choiceText(options, values, 'language')} ${EXAM_TRANSLATE_TEXT}`,
    SPEC_SVLF: renderLessonSpec(batchRule(Number(values.batchSize))),
  };
}

export const lessonSolveExam: PromptTemplate = {
  id: 'lesson-solve-exam',
  version: 2,
  output: 'svlf',
  outputVersion: SVLF_VERSION,
  title: 'Giải đề tự luận thành bài học',
  description:
    'Có đề thi tự luận (một hoặc nhiều đề) chưa có lời giải. Claude chép đề, giải từng câu từng bước kèm code / lưu đồ, ghi đáp án cuối và đánh dấu chỗ chưa chắc.',
  attachHint: 'Đính kèm PDF, Word hoặc ảnh chụp của đề.',
  options,
  body: BODY,
  vars,
  render: (opts, body) => fillTemplate(body ?? BODY, vars(opts)),
  example: lessonExampleOutput(EXAMPLE),
};
