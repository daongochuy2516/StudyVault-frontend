// Mẫu `quiz-solve`: tài liệu chỉ có đề trắc nghiệm, Claude chép và giải (08 §4.4).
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

{{SPEC_SVQF}}`;

const EXAMPLE = {
  format: 'studyvault.quiz',
  version: SVQF_VERSION,
  title: 'Đề kiểm tra giữa kỳ · Kinh tế vi mô',
  language: 'vi',
  sections: [
    {
      key: 'p1',
      title: 'Đề 1',
      questions: [
        {
          n: 1,
          stem: 'Khi giá một hàng hoá thông thường tăng, lượng cầu hàng hoá đó sẽ:',
          options: ['Tăng', 'Giảm', 'Không đổi', 'Không xác định được'],
          answer: 'B',
          explanation: 'Theo luật cầu, giá tăng thì lượng cầu giảm (các yếu tố khác không đổi).',
        },
        {
          n: 2,
          stem: 'Chi phí cơ hội của việc đi học đại học bao gồm:',
          options: ['Học phí', 'Thu nhập bỏ lỡ do không đi làm', 'Cả A và B', 'Tiền ăn hằng ngày'],
          answer: 'C',
          explanation:
            'Chi phí cơ hội gồm chi phí trực tiếp (học phí) và thu nhập bỏ lỡ; tiền ăn vẫn phải trả dù đi học hay không.',
          lockOptions: true,
          confidence: 'low',
          note: 'Một số giáo trình chỉ tính thu nhập bỏ lỡ (đáp án B); cần đối chiếu giáo trình môn học.',
        },
      ],
    },
  ],
};

/** Giá trị cho mọi chỗ trống `{{…}}` của BODY. */
function vars(opts?: Record<string, unknown>): Record<string, OptionValue> {
  const values = resolveOptions(options, opts);
  return { SPEC_SVQF: renderSpec(values) };
}

export const quizSolve: PromptTemplate = {
  id: 'quiz-solve',
  version: 3,
  output: 'svqf',
  outputVersion: SVQF_VERSION,
  title: 'Giải đề trắc nghiệm',
  description:
    'Có đề trắc nghiệm (ảnh chụp, PDF) nhưng không có đáp án. Claude chép đề, chọn đáp án kèm giải thích, đánh dấu câu không chắc.',
  attachHint: 'Đính kèm ảnh chụp hoặc PDF của đề.',
  options,
  body: BODY,
  vars,
  render: (opts, body) => fillTemplate(body ?? BODY, vars(opts)),
  example: exampleOutput(EXAMPLE),
};
