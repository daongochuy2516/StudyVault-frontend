import { CircleHelp } from 'lucide-react';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

// Ví dụ là cú pháp SVLF (không dịch), giữ nguyên chữ trong khối code.
const EXAMPLE_REF = ':::quiz item="trac-nghiem" ref="p1/12, p1/13"';
const EXAMPLE_INLINE = [
  ':::quiz',
  '{',
  '  "stem": "Phương thức tồn tại của vật chất là gì?",',
  '  "options": ["Không gian", "Vận động", "Thời gian"],',
  '  "answer": "B",',
  '  "explanation": "Vận động là phương thức tồn tại của vật chất."',
  '}',
  ':::',
].join('\n');

/** Mục "Câu hỏi trong bài học" (P6-16, khối `:::quiz` của SVLF v2, D-46). */
export function QuizEmbedsSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-embeds"
      icon={<CircleHelp className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('embeds.help.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('embeds.help.ref')}</li>
        <li>{t('embeds.help.inline')}</li>
      </ul>
      <pre className="overflow-x-auto rounded-lg border border-border bg-surface-2 p-3 font-mono text-xs text-text">
        {`${EXAMPLE_REF}\n\n${EXAMPLE_INLINE}`}
      </pre>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('embeds.help.answer')}</li>
        <li>{t('embeds.help.noAttempts')}</li>
        <li>{t('embeds.help.hidden')}</li>
        <li>{t('embeds.help.version')}</li>
      </ul>
    </HelpSectionFrame>
  );
}
