import { useEffect, useState } from 'react';
import { t } from '../../i18n/t';
import { Spinner } from '../ui/Spinner';
import { destToPageIndex, safeOutlineUrl } from './outline';
import type { PdfDocumentLike, PdfOutlineNode } from './types';

export interface PdfOutlineProps {
  doc: PdfDocumentLike;
  onNavigate: (pageIndex: number) => void;
}

type State = { status: 'loading' } | { status: 'done'; items: PdfOutlineNode[] };

export function PdfOutline({ doc, onNavigate }: PdfOutlineProps) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    doc.getOutline().then(
      (items) => alive && setState({ status: 'done', items: items ?? [] }),
      () => alive && setState({ status: 'done', items: [] }),
    );
    return () => {
      alive = false;
    };
  }, [doc]);

  if (state.status === 'loading') {
    return (
      <div className="flex justify-center p-4">
        <Spinner label={t('ui.loading')} />
      </div>
    );
  }
  if (state.items.length === 0) {
    return <p className="p-4 text-sm text-muted">{t('reader.pdf.noOutline')}</p>;
  }

  async function go(node: PdfOutlineNode) {
    const index = await destToPageIndex(doc, node.dest);
    if (index !== null) onNavigate(index);
  }

  const renderNodes = (nodes: PdfOutlineNode[], depth: number) => (
    <ul className={depth === 0 ? 'py-2' : 'pl-3'}>
      {nodes.map((node, i) => {
        const url = safeOutlineUrl(node.url);
        const title = node.title.trim() || t('reader.pdf.untitled');
        return (
          <li key={`${depth}-${i}`}>
            {url ? (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm text-accent hover:bg-surface-2 sm:min-h-9"
              >
                {title}
                <span className="sr-only"> {t('content.opensInNewTab')}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => void go(node)}
                disabled={!node.dest}
                className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm text-text hover:bg-surface-2 disabled:text-muted sm:min-h-9"
              >
                {title}
              </button>
            )}
            {node.items.length > 0 && depth < 6 && renderNodes(node.items, depth + 1)}
          </li>
        );
      })}
    </ul>
  );

  return <nav aria-label={t('reader.pdf.outline')}>{renderNodes(state.items, 0)}</nav>;
}
