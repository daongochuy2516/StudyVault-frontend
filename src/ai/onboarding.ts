// Trang "Hướng dẫn AI của bạn" (/admin/agent, Phase 7, D-54): dựng một prompt chi tiết, trung lập nhà cung
// cấp, để người dùng dán vào AI của mình (không có API trả phí). Prompt = AGENT_PREAMBLE (lời dặn chung) + thân
// mẫu có sẵn đã điền tuỳ chọn (kèm bản admin sửa nếu hợp lệ). Nội dung gửi AI, không qua t(); không nêu tên nhà
// cung cấp nào. Đặc tả: docs/project/baseline/08-ai-import-assistant.md §5.2.
import { withOverride, type PromptOverride } from './overrides';
import {
  lessonConvert,
  lessonSolveExam,
  pdfDocument,
  pdfExamKey,
  quizExtract,
  quizGenerate,
  quizSolve,
} from './templates';
import { resolveOptions } from './templates/options';
import type {
  OptionValue,
  OptionValues,
  PromptTemplate,
  TemplateId,
  TemplateOutput,
} from './templates/types';

/** Tăng khi sửa AGENT_PREAMBLE (ghi trong dòng đầu của lời dặn). */
export const AGENT_PREAMBLE_VERSION = 1;

/**
 * Trần độ dài prompt (ký tự). Ô chat của nhiều trợ lý AI cắt hoặc biến đoạn dán quá dài thành file đính
 * kèm; giữ dưới mức này để prompt luôn dán được nguyên văn.
 */
export const ONBOARDING_MAX_CHARS = 24_000;

/**
 * Lời dặn chung đặt trước mọi prompt (trang onboarding và bước Copy prompt của wizard). Chỉ nói cách làm
 * việc; nhiệm vụ và định dạng nằm ở thân mẫu phía sau. Không có chỗ trống `{{…}}`.
 */
export const AGENT_PREAMBLE = `[StudyVault · lời dặn chung cho trợ lý AI v${AGENT_PREAMBLE_VERSION}]
Bạn là trợ lý AI giúp tôi đưa tài liệu học vào web học tập StudyVault. Đọc hết tin nhắn này trước khi làm.
- Phần NHIỆM VỤ và ĐỊNH DẠNG ĐẦU RA bên dưới là bắt buộc. Phần trả lời bằng văn bản được dán nguyên văn vào web;
  web tự kiểm tra định dạng, nên sai một dấu ngoặc, một dấu phẩy là cả lô bị từ chối.
- Đọc hết mọi trang, mọi ảnh của tài liệu đính kèm trước khi bắt đầu. Không có tài liệu đính kèm hoặc không mở /
  không đọc được (file hỏng, chữ mờ, trang chỉ là ảnh mà bạn không đọc được) thì nói rõ trong một câu và dừng,
  không đoán nội dung.
- Không tìm trên mạng, không bịa nội dung, nguồn hay đường dẫn ảnh. Không chèn dấu trích dẫn của giao diện chat.
- Chỉ dùng công cụ chạy code hay tạo file khi nhiệm vụ yêu cầu một file; còn lại trả lời bằng văn bản đúng khối
  code mà đặc tả yêu cầu, không thêm lời dẫn hay lời kết.
- Kết quả dài: chia lô đúng như đặc tả, không rút gọn cho vừa một câu trả lời; tôi nhắn "tiếp" để nhận lô sau.
- Thiếu thông tin quan trọng thì hỏi lại MỘT câu ngắn trước khi làm.
---`;

/** Ghép lời dặn chung với prompt của mẫu (wizard và trang onboarding dùng chung). */
export function withPreamble(prompt: string): string {
  return `${AGENT_PREAMBLE}\n\n${prompt}`;
}

export const ONBOARDING_GOAL_IDS = [
  'quiz-extract',
  'quiz-generate',
  'quiz-solve',
  'lesson-convert',
  'lesson-solve-exam',
  'paper-key',
  'pdf-reading',
  'pdf-exam',
] as const;
export type OnboardingGoalId = (typeof ONBOARDING_GOAL_IDS)[number];

/** Bước tiếp theo sau khi có câu trả lời của AI. */
export type OnboardingNext =
  /** Dán vào wizard "Nhập bằng AI" (SVQF / SVLF). */
  | 'wizard'
  /** Tải file PDF lên thành mục PDF để đọc (không parse). */
  | 'pdf-item'
  /** Trình nhập đề thi PDF + bảng đáp án SVAF (/admin/import/paper). */
  | 'paper';

export interface OnboardingGoal {
  id: OnboardingGoalId;
  template: PromptTemplate;
  /** Tuỳ chọn cố định của mục tiêu (ẩn khỏi form, luôn ghi đè giá trị người dùng). */
  fixed: Readonly<OptionValues>;
  /** Tuỳ chọn ẩn khỏi form mà không cố định (không dùng với mục tiêu này). */
  hidden: readonly string[];
  next: OnboardingNext;
  /**
   * Gợi ý riêng của mục tiêu cho tuỳ chọn trên form (thay gợi ý chung của mẫu, `null` = bỏ): mẫu dùng chung
   * cho nhiều mục tiêu có gợi ý nói cả hai trường hợp. Chỉ đổi chữ hiện trên form, không đổi prompt.
   */
  hints?: Readonly<Record<string, string | null>>;
  /** AI không tạo được file PDF: mục tiêu gợi ý thay thế. */
  fallback?: OnboardingGoalId;
}

export const ONBOARDING_GOALS: readonly OnboardingGoal[] = [
  { id: 'quiz-extract', template: quizExtract, fixed: {}, hidden: [], next: 'wizard' },
  { id: 'quiz-generate', template: quizGenerate, fixed: {}, hidden: [], next: 'wizard' },
  { id: 'quiz-solve', template: quizSolve, fixed: {}, hidden: [], next: 'wizard' },
  { id: 'lesson-convert', template: lessonConvert, fixed: {}, hidden: [], next: 'wizard' },
  { id: 'lesson-solve-exam', template: lessonSolveExam, fixed: {}, hidden: [], next: 'wizard' },
  { id: 'paper-key', template: pdfExamKey, fixed: {}, hidden: [], next: 'paper' },
  {
    id: 'pdf-reading',
    template: pdfDocument,
    fixed: { kind: 'reading' },
    hidden: ['count'],
    hints: { style: null },
    next: 'pdf-item',
    fallback: 'lesson-convert',
  },
  {
    id: 'pdf-exam',
    template: pdfDocument,
    fixed: { kind: 'exam' },
    hidden: [],
    hints: { style: 'Cách viết lời giải trong bảng đáp án.', count: null },
    next: 'paper',
    fallback: 'quiz-generate',
  },
];

export function findGoal(id: string | null | undefined): OnboardingGoal | undefined {
  return ONBOARDING_GOALS.find((g) => g.id === id);
}

/** Mẫu của mục tiêu với bản admin sửa (nếu hợp lệ). */
export function goalTemplate(
  goal: OnboardingGoal,
  overrides?: readonly PromptOverride[],
): PromptTemplate {
  return withOverride(
    goal.template,
    overrides?.find((o) => o.templateId === goal.template.id),
  );
}

/** Tuỳ chọn hiện trên form của mục tiêu (bỏ tuỳ chọn cố định / ẩn, thay gợi ý theo `hints`). */
export function visibleOptions(goal: OnboardingGoal): PromptTemplate['options'] {
  return goal.template.options
    .filter((o) => !(o.key in goal.fixed) && !goal.hidden.includes(o.key))
    .map((o) => {
      const hint = goal.hints?.[o.key];
      if (hint === undefined) return o;
      const { hint: _base, ...rest } = o;
      return hint === null ? rest : { ...rest, hint };
    });
}

/** Giá trị tuỳ chọn cuối cùng: giá trị người dùng đã qua zod, rồi ghi đè bằng tuỳ chọn cố định. */
export function goalOptions(
  goal: OnboardingGoal,
  raw: Record<string, unknown> = {},
): Record<string, OptionValue> {
  return { ...resolveOptions(goal.template.options, raw), ...goal.fixed };
}

export interface OnboardingPrompt {
  text: string;
  templateId: TemplateId;
  templateVersion: number;
  output: TemplateOutput;
  /** Bản admin sửa bị bỏ qua vì prompt dựng từ nó vượt ONBOARDING_MAX_CHARS. */
  overrideSkipped: boolean;
}

/**
 * Prompt đầy đủ cho mục tiêu: AGENT_PREAMBLE + thân mẫu đã điền tuỳ chọn. Bản admin sửa làm prompt vượt
 * trần thì dùng bản trong code (test giữ mọi bản trong code dưới trần).
 */
export function buildOnboardingPrompt(
  goalId: OnboardingGoalId,
  raw: Record<string, unknown> = {},
  overrides?: readonly PromptOverride[],
): OnboardingPrompt {
  const goal = findGoal(goalId);
  if (!goal) throw new Error(`Unknown onboarding goal: ${goalId}`);
  const opts = goalOptions(goal, raw);
  const custom = goalTemplate(goal, overrides);
  let text = withPreamble(custom.render(opts));
  let overrideSkipped = false;
  if (custom !== goal.template && text.length > ONBOARDING_MAX_CHARS) {
    text = withPreamble(goal.template.render(opts));
    overrideSkipped = true;
  }
  return {
    text,
    templateId: goal.template.id,
    templateVersion: goal.template.version,
    output: goal.template.output,
    overrideSkipped,
  };
}

/** Tên file khi tải prompt về (.md). */
export function onboardingFileName(goalId: OnboardingGoalId): string {
  return `studyvault-prompt-${goalId}.md`;
}
