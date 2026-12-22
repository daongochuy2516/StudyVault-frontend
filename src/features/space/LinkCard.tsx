import { ExternalLink } from 'lucide-react';
import type { Item } from '../../api/items';
import { MarkdownView } from '../../components/MarkdownView';
import { Badge } from '../../components/ui';
import { t } from '../../i18n/t';
import { safeHttpUrl } from './links';

/** Trình xem mục loại link: ghi chú + nút mở trang ngoài ở tab mới. */
export function LinkCard({ item }: { item: Item }) {
  const url = safeHttpUrl(item.links?.url);
  const note = item.links?.note_md;

  return (
    <article className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">{item.title}</h1>
          {item.status === 'draft' && <Badge tone="warning">{t('space.draft')}</Badge>}
        </div>
        {item.summary && <p className="text-muted">{item.summary}</p>}
      </header>

      {note && <MarkdownView>{note}</MarkdownView>}

      {url ? (
        <div className="space-y-2">
          <a
            href={url.href}
            target="_blank"
            rel="noopener noreferrer"
            // Viết nguyên chuỗi thay vì buttonClasses + ghi đè: cx không gộp class trùng thuộc tính
            // (h-10 / h-12, text-sm / text-base) nên lớp nào thắng phụ thuộc thứ tự CSS sinh ra.
            className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-6 text-base font-medium text-accent-fg transition-colors hover:bg-accent-hover sm:w-auto"
          >
            <ExternalLink className="size-5" aria-hidden="true" />
            {t('item.openLink')}
            <span className="sr-only"> {t('content.opensInNewTab')}</span>
          </a>
          <p className="break-all text-sm text-muted">
            {t('item.opensAt', { host: url.hostname })}
          </p>
        </div>
      ) : (
        // Không dùng role=alert: đây là nội dung tĩnh lúc mở trang, không phải thông báo mới.
        <p className="text-sm text-danger">{t('item.badLink')}</p>
      )}
    </article>
  );
}
