import type { ComponentType } from 'react';
import type { TranslationKey } from '../../../i18n/vi';
import { ClaudeProjectSection } from './ClaudeProjectSection';
import { ClaudeSkillSection } from './claudeSkill';
import { DataSection } from './DataSection';
import { EditorsSection } from './editors';
import { ErrorsSection } from './ErrorsSection';
import type { HelpSectionProps } from './HelpSectionFrame';
import { ImportSection } from './ImportSection';
import { PwaSection } from './pwa';
import { ReviewSection } from './review';
import { ReaderSection } from './reader';
import { SearchHelpSection } from './search';
import { AnnotationsSection } from './annotations';
import { TrashSection } from './trash';
import { AuditSection } from './audit';
import { DuplicateSection } from './duplicate';
import { QuizEmbedsSection } from './embeds';
import { EmailAuthHelpSection } from '../../auth/EmailAuthHelpSection';
import { ViewStatsSection } from './viewStats';
import { AgentSection } from './agent';

/** Ai thấy mục: không đặt = mọi người; 'editor' = biên tập viên và admin; 'admin' = chỉ admin. */
export type HelpSectionNeed = 'admin' | 'editor';

export interface HelpSection {
  /** Neo trên URL (/help#id). Đừng đổi: link trong app và tài liệu trỏ tới. */
  id: string;
  /** Tiêu đề mục, cũng là chữ trong mục lục. */
  titleKey: TranslationKey;
  Component: ComponentType<HelpSectionProps>;
  need?: HelpSectionNeed;
}

/** Các mục của trang /help, theo thứ tự hiển thị. Thêm mục = thêm một dòng. */
export const HELP_SECTIONS: readonly HelpSection[] = [
  { id: 'nhap-bang-ai', titleKey: 'help.import.title', Component: ImportSection },
  { id: 'claude-project', titleKey: 'help.project.title', Component: ClaudeProjectSection },
  { id: 'claude-skill', titleKey: 'help.skill.title', Component: ClaudeSkillSection },
  { id: 'ai-cua-ban', titleKey: 'help.agent.title', Component: AgentSection, need: 'editor' },
  { id: 'loi-thuong-gap', titleKey: 'help.errors.title', Component: ErrorsSection },
  { id: 'du-lieu', titleKey: 'help.data.title', Component: DataSection },
  { id: 'luot-xem', titleKey: 'ops.help.title', Component: ViewStatsSection },
  { id: 'bien-tap-vien', titleKey: 'members.help.title', Component: EditorsSection },
  { id: 'on-tap-ngat-quang', titleKey: 'help.review.title', Component: ReviewSection },
  { id: 'doc-bai', titleKey: 'help.reader.title', Component: ReaderSection },
  { id: 'tim-kiem', titleKey: 'search.help.title', Component: SearchHelpSection },
  { id: 'ghi-chu', titleKey: 'annot.help.title', Component: AnnotationsSection },
  { id: 'cau-hoi-trong-bai', titleKey: 'embeds.help.title', Component: QuizEmbedsSection },
  { id: 'quen-mat-khau', titleKey: 'emailAuth.help.title', Component: EmailAuthHelpSection },
  { id: 'cai-len-man-hinh-chinh', titleKey: 'help.pwa.title', Component: PwaSection },
  { id: 'thung-rac', titleKey: 'trash.help.title', Component: TrashSection, need: 'editor' },
  { id: 'nhat-ky', titleKey: 'audit.help.title', Component: AuditSection, need: 'editor' },
  {
    id: 'nhan-ban',
    titleKey: 'duplicate.help.title',
    Component: DuplicateSection,
    need: 'editor',
  },
];

/** Mục người xem được thấy (cùng luật với visibleNav của trang quản trị). */
export function visibleSections<T extends { need?: HelpSectionNeed }>(
  sections: readonly T[],
  { isAdmin, isEditor }: { isAdmin: boolean; isEditor: boolean },
): T[] {
  return sections.filter(
    (s) => s.need === undefined || isAdmin || (s.need === 'editor' && isEditor),
  );
}
