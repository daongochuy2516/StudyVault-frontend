// Đường dẫn "bước tiếp theo" của trang /admin/agent (D-54), các lối vào trang, khoá i18n của mục tiêu.
import type { OnboardingGoalId } from '../../../ai/onboarding';
import type { TemplateId } from '../../../ai/templates/types';
import type { TranslationKey } from '../../../i18n/vi';

export const AGENT_PATH = '/admin/agent';
export const PAPER_IMPORT_PATH = '/admin/import/paper';
export const SPACES_PATH = '/admin/spaces';

/** Trang onboarding mở sẵn một mục tiêu (?goal=). */
export function goalHref(goal: OnboardingGoalId): string {
  return `${AGENT_PATH}?goal=${goal}`;
}

/** Wizard "Nhập bằng AI" chọn sẵn mẫu và mở bước Dán (`useTemplateParam` đọc ?template=). */
export function wizardPasteHref(template: TemplateId): string {
  return `/admin/import?template=${encodeURIComponent(template)}&step=paste`;
}

/** Tab Mục của một không gian (nơi thêm mục PDF). */
export function spaceItemsHref(spaceId: string): string {
  return `${SPACES_PATH}/${encodeURIComponent(spaceId)}?tab=items`;
}

/** Khoá i18n tên mục tiêu (onboarding.goal.<id>). */
export function goalTitleKey(id: OnboardingGoalId): TranslationKey {
  return `onboarding.goal.${id}` as TranslationKey;
}

/** Khoá i18n mô tả mục tiêu (onboarding.goal.<id>.body). */
export function goalBodyKey(id: OnboardingGoalId): TranslationKey {
  return `onboarding.goal.${id}.body` as TranslationKey;
}
