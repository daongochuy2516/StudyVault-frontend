// Mẫu `quiz-solve`: tài liệu chỉ có đề trắc nghiệm, AI chép và giải (08 §4.4).
import { SVQF_VERSION } from '../../formats';
import { batchSizeOption, exampleOutput, languageOption, renderSpec } from './common';
import { fillTemplate, resolveOptions } from './options';
import type { OptionValue, PromptTemplate, TemplateOption } from './types';

const options: readonly TemplateOption[] = [languageOption, batchSizeOption];

const BODY = `Bạn là trợ lý giải đề cho web học tập StudyVault. Tài liệu đính kèm là đề trắc nghiệm KHÔNG có đáp án.

NHIỆM VỤ: Chép từng câu sang SVQF và chọn đáp án đúng.
- Chép đề và phương án trung thành: giữ nguyên câu chữ, thứ tự phương án và số câu như tài liệu.
  Chỉ sửa lỗi hiển thị rõ ràng do chuyển đổi PDF (vỡ dòng, khoảng trắng thừa, dấu tiếng Việt bị tách).
  Không sửa chính tả, dấu câu hay kiểu dấu ngoặc kép của tài liệu (giữ " hay “ ” như bản gốc).
- Không bỏ sót câu nào, không thêm câu mới, không gộp câu. Đề chia phần thì giữ các phần như đề.
- Với mỗi câu, suy luận cẩn thận rồi điền "answer" và "explanation" ngắn gọn nêu lý do.
- Câu nào không chắc chắn (kiến thức mơ hồ, đề có vẻ sai, nhiều đáp án hợp lý) thì ghi
  "confidence": "low" và "note" nói rõ vì sao. Người soạn sẽ duyệt lại các câu này.
- Hình trong đề: chép đúng hình gốc thành ảnh "asset:" (kèm danh sách ảnh cần tải lên); chỉ vẽ lại bằng bảng /
  Mermaid khi chép lại được chính xác hoàn toàn.

{{SPEC_SVQF}}`;

const EXAMPLE = {
  format: 'studyvault.quiz',
  version: SVQF_VERSION,
  title: 'Đề kiểm tra giữa kỳ · Toán 12',
  language: 'vi',
  sections: [
    {
      key: 'p1',
      title: 'Đề 1',
      questions: [
        {
          n: 1,
          stem: 'Tích phân $\\int_0^1 2x\\,dx$ bằng',
          options: ['$0$', '$\\frac{1}{2}$', '$1$', '$2$'],
          answer: 'C',
          explanation: '$\\int_0^1 2x\\,dx = \\left[x^2\\right]_0^1 = 1$.',
        },
        {
          n: 2,
          stem: 'Cho hình chóp $S.ABCD$ có đáy là hình vuông, $SA \\perp (ABCD)$ (hình bên).\n\n![Hình chóp S.ABCD](asset:p1-c2.png)\n\nGóc giữa đường thẳng $SC$ và mặt phẳng $(ABCD)$ là góc nào?',
          options: ['$\\widehat{SCA}$', '$\\widehat{SCB}$', '$\\widehat{SAC}$', '$\\widehat{CSA}$'],
          answer: 'A',
          explanation:
            'Hình chiếu của $SC$ lên $(ABCD)$ là $AC$, nên góc cần tìm là $\\widehat{SCA}$.',
        },
        {
          n: 3,
          stem: 'Mệnh đề nào sau đây đúng với mọi số thực $x$?',
          options: ['$\\sqrt{x^2} = x$', '$\\sqrt{x^2} = |x|$', '$(\\sqrt{x})^2 = x$', 'Cả A và C'],
          answer: 'B',
          explanation:
            '$\\sqrt{x^2} = |x|$ với mọi $x$; A sai khi $x < 0$, C chỉ có nghĩa khi $x \\ge 0$.',
          lockOptions: true,
          confidence: 'low',
          note: 'Ảnh đề bị mờ ở phương án D, cần đối chiếu bản gốc.',
        },
      ],
    },
  ],
};

/** Ảnh mà ví dụ dùng: danh sách "Ảnh cần tải lên" sau khối JSON. */
const EXAMPLE_IMAGES = [['p1-c2.png', 'hình chóp S.ABCD, câu 2, trang 1']] as const;

/** Giá trị cho mọi chỗ trống `{{…}}` của BODY. */
function vars(opts?: Record<string, unknown>): Record<string, OptionValue> {
  const values = resolveOptions(options, opts);
  return { SPEC_SVQF: renderSpec(values) };
}

export const quizSolve: PromptTemplate = {
  id: 'quiz-solve',
  version: 4,
  output: 'svqf',
  outputVersion: SVQF_VERSION,
  title: 'Giải đề trắc nghiệm',
  description:
    'Có đề trắc nghiệm (ảnh chụp, PDF) nhưng không có đáp án. AI chép đề, chọn đáp án kèm giải thích, đánh dấu câu không chắc.',
  attachHint: 'Đính kèm ảnh chụp hoặc PDF của đề.',
  options,
  body: BODY,
  vars,
  render: (opts, body) => fillTemplate(body ?? BODY, vars(opts)),
  example: exampleOutput(EXAMPLE, undefined, EXAMPLE_IMAGES),
};
