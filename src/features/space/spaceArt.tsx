import {
  Atom,
  BookOpen,
  Brain,
  Calculator,
  Code,
  FileText,
  FlaskConical,
  Globe,
  GraduationCap,
  Landmark,
  Languages,
  Lightbulb,
  ListChecks,
  Microscope,
  Music,
  NotebookPen,
  Palette,
  Scale,
  Sigma,
  type LucideIcon,
  ExternalLink,
  EyeOff,
  File,
  Lock,
  UserRound,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { publicFileUrl } from '../../api/files';
import type { Visibility } from '../../api/spaces';
import { Badge, cx, type BadgeTone } from '../../components/ui';
import { t } from '../../i18n/t';
import type { TranslationKey } from '../../i18n/vi';
import { accentClasses, toAccent } from '../../lib/colors';

// Cột `icon` là "tên icon lucide hoặc emoji" (06-data-model). Nhập cả bộ lucide theo tên sẽ kéo
// hàng nghìn icon vào bundle, nên chỉ nhận một bộ nhỏ hay dùng cho môn học; tên lạ → chữ cái đầu.
const SPACE_ICONS: Record<string, LucideIcon> = {
  atom: Atom,
  'book-open': BookOpen,
  book: BookOpen,
  brain: Brain,
  calculator: Calculator,
  code: Code,
  'file-text': FileText,
  'flask-conical': FlaskConical,
  flask: FlaskConical,
  globe: Globe,
  'graduation-cap': GraduationCap,
  landmark: Landmark,
  languages: Languages,
  lightbulb: Lightbulb,
  'list-checks': ListChecks,
  microscope: Microscope,
  music: Music,
  'notebook-pen': NotebookPen,
  notebook: NotebookPen,
  palette: Palette,
  scale: Scale,
  sigma: Sigma,
};

const EMOJI = /\p{Extended_Pictographic}/u;

interface SpaceLike {
  title: string;
  icon: string | null;
  accent: string | null;
  cover_path: string | null;
}

/** Icon của không gian: emoji, icon lucide trong bộ nhỏ, hoặc chữ cái đầu của tiêu đề. */
export function SpaceIcon({ space, className }: { space: SpaceLike; className?: string }) {
  const raw = space.icon?.trim() ?? '';
  if (raw && EMOJI.test(raw)) {
    return (
      <span aria-hidden="true" className={cx('leading-none', className)}>
        {raw}
      </span>
    );
  }
  const Icon = SPACE_ICONS[raw.toLowerCase()];
  if (Icon) return <Icon aria-hidden="true" className={cx('size-[1em]', className)} />;
  const letter = Array.from(space.title.trim())[0]?.toUpperCase() ?? '?';
  return (
    <span aria-hidden="true" className={cx('font-bold leading-none', className)}>
      {letter}
    </span>
  );
}

/**
 * Ảnh bìa (luôn công khai, đọc thẳng qua Worker) hoặc nền màu nhấn kèm icon.
 * Ảnh lỗi (đã xoá, mạng chập chờn) thì rơi về nền màu thay vì để khung trống.
 */
export function SpaceCover({
  space,
  className,
  iconClassName = 'text-3xl',
}: {
  space: SpaceLike;
  /** Kích thước khung, ví dụ 'aspect-video w-full'. */
  className?: string;
  iconClassName?: string;
}) {
  const url = publicFileUrl(space.cover_path);
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={cx('bg-surface-2 object-cover', className)}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={cx(
        'flex items-center justify-center',
        accentClasses(toAccent(space.accent)).gradient,
        className,
      )}
    >
      <span className="flex size-16 items-center justify-center rounded-2xl bg-surface/90 text-text shadow-sm">
        <SpaceIcon space={space} className={iconClassName} />
      </span>
    </div>
  );
}

// Icon lucide thay emoji: emoji ổ khoá mở / đóng ở cỡ chữ nhỏ trông gần như nhau.
const ACCESS: Record<Visibility, { Icon: LucideIcon; key: TranslationKey; tone: BadgeTone }> = {
  public: { Icon: Globe, key: 'space.access.public', tone: 'success' },
  password: { Icon: Lock, key: 'space.access.password', tone: 'warning' },
  members: { Icon: UserRound, key: 'space.access.members', tone: 'accent' },
  restricted: { Icon: Users, key: 'space.access.restricted', tone: 'accent' },
  private: { Icon: EyeOff, key: 'space.access.private', tone: 'neutral' },
};

/** Huy hiệu mức truy cập: luôn có chữ, không chỉ dựa vào màu. */
export function AccessBadge({ visibility, className }: { visibility: string; className?: string }) {
  const a = ACCESS[visibility as Visibility] ?? ACCESS.private;
  return (
    <Badge
      tone={a.tone}
      className={className}
      icon={<a.Icon aria-hidden="true" className="size-3.5" />}
    >
      {t(a.key)}
    </Badge>
  );
}

const ITEM_ICONS: Record<string, LucideIcon> = {
  quiz: ListChecks,
  lesson: BookOpen,
  pdf: FileText,
  html: Code,
  link: ExternalLink,
};

const ITEM_LABELS: Record<string, TranslationKey> = {
  quiz: 'item.type.quiz',
  lesson: 'item.type.lesson',
  pdf: 'item.type.pdf',
  html: 'item.type.html',
  link: 'item.type.link',
};

/** Nhãn loại mục cho trình đọc màn hình; loại chưa biết (bản sau thêm) trả chuỗi rỗng. */
export function itemTypeLabel(type: string): string {
  const key = ITEM_LABELS[type];
  return key ? t(key) : '';
}

export function ItemTypeIcon({ type, className }: { type: string; className?: string }) {
  const Icon = ITEM_ICONS[type] ?? File;
  return <Icon aria-hidden="true" className={cx('size-5', className)} />;
}
