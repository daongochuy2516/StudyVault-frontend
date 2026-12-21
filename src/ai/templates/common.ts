// Tuỳ chọn và đoạn prompt dùng chung giữa các mẫu (quiz: SVQF, bài học: SVLF).
import { SVQF_LIMITS } from '../../formats';
import { fillTemplate } from './options';
import { BATCH_END, SPEC_SVLF, SPEC_SVQF } from './specs';
import type { OptionValues, TemplateOption } from './types';

export const FENCE = '```';

export const languageOption: TemplateOption = {
  key: 'language',
  kind: 'select',
  label: 'Ngôn ngữ',
  hint: 'Ngôn ngữ của câu hỏi, ghi vào trường "language".',
  default: 'vi',
  // `value` là mã ghi vào "language"; `text` là tên ngôn ngữ chèn vào câu lệnh (mẫu soạn câu hỏi).
  choices: [
    { value: 'vi', label: 'Tiếng Việt', text: 'tiếng Việt' },
    { value: 'en', label: 'Tiếng Anh', text: 'tiếng Anh' },
  ],
};

export const batchSizeOption: TemplateOption = {
  key: 'batchSize',
  kind: 'number',
  label: 'Số câu mỗi lô',
  hint: 'Tài liệu dài thì Claude chia nhiều lô; gõ "tiếp" để lấy lô sau.',
  default: 80,
  min: 10,
  max: 200,
  step: 10,
};

/** `SPEC_SVQF` đã điền ngôn ngữ và cỡ lô. */
export function renderSpec(values: OptionValues): string {
  return fillTemplate(SPEC_SVQF, {
    language: String(values.language ?? 'vi'),
    batchSize: Number(values.batchSize ?? batchSizeOption.default),
  });
}

/** Ghép ví dụ đầu ra như Claude trả lời: một khối ```json rồi dòng trạng thái lô. */
export function exampleOutput(doc: unknown, status = 'HẾT'): string {
  return `${FENCE}json\n${JSON.stringify(doc, null, 2)}\n${FENCE}\n\n${status}`;
}

export const MAX_COUNT = SVQF_LIMITS.questionsPerImport;

// ---- Mẫu bài học (SVLF) ------------------------------------------------------------------------

/**
 * Ngôn ngữ viết bài học. SVLF không có trường "language" nên đây chỉ là câu lệnh; mặc định giữ ngôn ngữ
 * của tài liệu (chép trung thành thì không tự dịch).
 */
export const lessonLanguageOption: TemplateOption = {
  key: 'language',
  kind: 'select',
  label: 'Ngôn ngữ',
  hint: 'Ngôn ngữ viết bài học.',
  default: 'source',
  choices: [
    { value: 'source', label: 'Như tài liệu', text: 'giữ ngôn ngữ của tài liệu, không dịch.' },
    {
      value: 'vi',
      label: 'Tiếng Việt',
      text: 'viết bằng tiếng Việt có dấu; tài liệu bằng ngôn ngữ khác thì dịch sát nghĩa, thuật ngữ chuyên ngành ghi kèm từ gốc trong ngoặc ở lần đầu, ví dụ "ngăn xếp (stack)". Code, công thức, tên riêng giữ nguyên.',
    },
    {
      value: 'en',
      label: 'Tiếng Anh',
      text: 'viết bằng tiếng Anh; tài liệu bằng ngôn ngữ khác thì dịch sát nghĩa. Code, công thức, tên riêng giữ nguyên.',
    },
  ],
};

/** `SPEC_SVLF` đã điền câu chia lô của mẫu. */
export function renderLessonSpec(batchRule: string): string {
  return fillTemplate(SPEC_SVLF, { batchRule });
}

/**
 * Ghép ví dụ đầu ra như Claude trả lời: một khối ````markdown, danh sách ảnh cần tải lên (nếu có),
 * rồi dòng trạng thái lô.
 */
export function lessonExampleOutput(
  svlf: string,
  images: readonly (readonly [name: string, where: string])[] = [],
  status = BATCH_END,
): string {
  const list =
    images.length > 0
      ? `\n\nẢnh cần tải lên:\n${images.map(([name, where]) => `- ${name}: ${where}`).join('\n')}`
      : '';
  return `${FENCE}\`markdown\n${svlf.trim()}\n${FENCE}\`${list}\n\n${status}`;
}
