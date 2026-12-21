// Tuỳ chọn và đoạn prompt dùng chung giữa các mẫu (quiz: SVQF, bài học: SVLF, bảng đáp án: SVAF).
import { SVQF_LIMITS } from '../../formats';
import { fillTemplate } from './options';
import { BATCH_END, IMAGE_LIST_TITLE, SPEC_SVAF, SPEC_SVLF, SPEC_SVQF } from './specs';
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
  hint: 'Tài liệu dài thì AI chia nhiều lô; gõ "tiếp" để lấy lô sau.',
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

/** Danh sách "Ảnh cần tải lên" sau khối kết quả (rỗng khi không có ảnh). */
function imageList(images: readonly (readonly [name: string, where: string])[]): string {
  return images.length > 0
    ? `\n\n${IMAGE_LIST_TITLE}\n${images.map(([name, where]) => `- ${name}: ${where}`).join('\n')}`
    : '';
}

/**
 * Ghép ví dụ đầu ra như AI trả lời: một khối ```json, danh sách ảnh cần tải lên (nếu có), rồi dòng
 * trạng thái lô.
 */
export function exampleOutput(
  doc: unknown,
  status = BATCH_END,
  images: readonly (readonly [name: string, where: string])[] = [],
): string {
  return `${FENCE}json\n${JSON.stringify(doc, null, 2)}\n${FENCE}${imageList(images)}\n\n${status}`;
}

/** `SPEC_SVAF` đã điền ngôn ngữ và cỡ lô (mẫu bảng đáp án, mẫu đề thi PDF). */
export function renderKeySpec(values: { language?: unknown; batchSize?: unknown }): string {
  return fillTemplate(SPEC_SVAF, {
    language: String(values.language ?? 'vi'),
    batchSize: Number(values.batchSize ?? keyBatchSizeOption.default),
  });
}

/** Cỡ lô của bảng đáp án: mỗi câu chỉ một dòng nên lô lớn hơn lô câu hỏi. */
export const keyBatchSizeOption: TemplateOption = {
  key: 'batchSize',
  kind: 'number',
  label: 'Số câu mỗi lô',
  hint: 'Đề dài thì AI chia nhiều lô; gõ "tiếp" để lấy lô sau.',
  default: 200,
  min: 50,
  max: 500,
  step: 50,
};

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
 * Ghép ví dụ đầu ra như AI trả lời: một khối ````markdown, danh sách ảnh cần tải lên (nếu có),
 * rồi dòng trạng thái lô.
 */
export function lessonExampleOutput(
  svlf: string,
  images: readonly (readonly [name: string, where: string])[] = [],
  status = BATCH_END,
): string {
  return `${FENCE}\`markdown\n${svlf.trim()}\n${FENCE}\`${imageList(images)}\n\n${status}`;
}
