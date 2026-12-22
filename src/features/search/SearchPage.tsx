import {
  BookOpen,
  Code,
  FileText,
  FolderOpen,
  Link2,
  ListChecks,
  MessageCircleQuestion,
  Search,
  SearchX,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router';
import { errorMessage } from '../../api/errors';
import {
  searchTextState,
  useSearch,
  type SearchHit,
  type SearchKind,
  type SearchResult,
} from '../../api/search';
import { Badge, Button, EmptyState, IconButton, LoadError, cx } from '../../components/ui';
import { inputClass } from '../../components/ui/fieldStyles';
import { t } from '../../i18n/t';
import type { TranslationKey } from '../../i18n/vi';
import { highlightTerms } from './highlightTerms';
import { hitHref } from './links';
import {
  SEARCH_TYPES,
  groupHits,
  kindsForType,
  parseSearchType,
  parseSpaceParam,
  queryTerms,
  type SearchGroup,
  type SearchType,
} from './searchParams';
import { SEARCH_INPUT_ID } from './shortcut';

const TYPE_LABEL: Record<SearchType, TranslationKey> = {
  all: 'search.type.all',
  space: 'search.type.space',
  lesson: 'search.type.lesson',
  quiz: 'search.type.quiz',
  question: 'search.type.question',
  other: 'search.type.other',
};

const GROUP_LABEL: Record<SearchGroup, TranslationKey> = {
  space: 'search.group.space',
  lesson: 'search.group.lesson',
  quiz: 'search.group.quiz',
  question: 'search.group.question',
  other: 'search.group.other',
};

const KIND_LABEL: Record<SearchKind, TranslationKey> = {
  space: 'search.kind.space',
  lesson: 'search.kind.lesson',
  quiz: 'search.kind.quiz',
  question: 'search.kind.question',
  pdf: 'search.kind.pdf',
  html: 'search.kind.html',
  link: 'search.kind.link',
};

const KIND_ICON: Record<SearchKind, LucideIcon> = {
  space: FolderOpen,
  lesson: BookOpen,
  quiz: ListChecks,
  question: MessageCircleQuestion,
  pdf: FileText,
  html: Code,
  link: Link2,
};

function Highlighted({ text, terms }: { text: string; terms: readonly string[] }) {
  return (
    <>
      {highlightTerms(text, terms).map((s, i) =>
        s.match ? (
          <mark key={i} className="rounded-sm bg-accent-soft px-0.5 text-text">
            {s.text}
          </mark>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

function hitTitle(hit: SearchHit): string {
  if (hit.kind === 'space') return hit.space_title;
  return hit.item_title ?? hit.space_title;
}

function ResultCard({
  hit,
  q,
  terms,
  onOnlySpace,
}: {
  hit: SearchHit;
  q: string;
  terms: readonly string[];
  onOnlySpace?: (hit: SearchHit) => void;
}) {
  const Icon = KIND_ICON[hit.kind];
  return (
    <li className="rounded-xl border border-border bg-surface transition-colors hover:bg-surface-2">
      <Link
        to={hitHref(hit, q)}
        className="flex min-h-11 gap-3 rounded-xl p-3 outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span
          aria-hidden="true"
          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"
        >
          <Icon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words font-medium text-text">
              <Highlighted text={hitTitle(hit)} terms={terms} />
            </span>
            {hit.kind === 'question' && hit.number !== null && (
              <Badge tone="accent">{t('search.questionNumber', { number: hit.number })}</Badge>
            )}
            <span className="sr-only">· {t(KIND_LABEL[hit.kind])}</span>
          </span>
          {hit.kind !== 'space' && (
            <span className="min-w-0 break-words text-xs text-muted">{hit.space_title}</span>
          )}
          {hit.kind === 'lesson' && hit.heading && (
            <span className="min-w-0 break-words text-xs font-medium text-accent">
              {t('search.inHeading', { heading: hit.heading })}
            </span>
          )}
          {hit.excerpt !== '' && (
            <span className="line-clamp-3 min-w-0 break-words text-sm text-muted">
              <Highlighted text={hit.excerpt} terms={terms} />
            </span>
          )}
        </span>
      </Link>
      {hit.kind === 'space' && onOnlySpace && (
        <div className="border-t border-border px-3 py-1">
          <Button variant="ghost" size="sm" onClick={() => onOnlySpace(hit)}>
            {t('search.onlyThisSpace')}
          </Button>
        </div>
      )}
    </li>
  );
}

function ResultGroups({
  pages,
  q,
  onOnlySpace,
  showSpaceAction,
}: {
  pages: readonly SearchResult[];
  q: string;
  onOnlySpace: (hit: SearchHit) => void;
  showSpaceAction: boolean;
}) {
  const hits = useMemo(() => pages.flatMap((p) => p.hits), [pages]);
  const groups = useMemo(() => groupHits(hits), [hits]);
  const terms = useMemo(() => queryTerms(q), [q]);
  return (
    <div className="flex flex-col gap-6">
      {groups.map(({ group, hits: list }) => (
        <section key={group} aria-labelledby={`search-group-${group}`} className="space-y-2">
          <h2 id={`search-group-${group}`} className="text-sm font-semibold text-muted">
            {t('search.groupCount', { label: t(GROUP_LABEL[group]), count: list.length })}
          </h2>
          <ul className="flex flex-col gap-2">
            {list.map((hit) => (
              <ResultCard
                key={`${hit.kind}:${hit.question_id ?? hit.item_id ?? hit.space_id}`}
                hit={hit}
                q={q}
                terms={terms}
                onOnlySpace={showSpaceAction ? onOnlySpace : undefined}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Trang /search?q=&type=&space= (P6-10, D-45). */
export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const type = parseSearchType(params.get('type'));
  const spaceId = parseSpaceParam(params.get('space'));
  const inputRef = useRef<HTMLInputElement>(null);

  // Trang mở để tìm: đưa focus vào ô (cả khi mở bằng phím /).
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Ô tìm giữ state riêng (bộ gõ tiếng Việt không giật), ghi lên URL sau 300 ms ngừng gõ.
  const [text, setText] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    // URL đổi từ ngoài (Back / Forward, link): ô tìm theo URL.
    setSyncedQ(q);
    setText(q);
  }

  const setParamsRef = useRef(setParams);
  useEffect(() => {
    setParamsRef.current = setParams;
  });

  const writeQ = useCallback((value: string) => {
    setParamsRef.current(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value.trim() === '') next.delete('q');
        else next.set('q', value);
        return next;
      },
      { replace: true },
    );
  }, []);

  useEffect(() => {
    if (text === q) return;
    const id = window.setTimeout(() => writeQ(text), 300);
    return () => window.clearTimeout(id);
  }, [text, q, writeQ]);

  function setType(next: SearchType) {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      if (text !== q) {
        if (text.trim() === '') p.delete('q');
        else p.set('q', text);
      }
      if (next === 'all') p.delete('type');
      else p.set('type', next);
      return p;
    });
  }

  function setSpace(id: string | null) {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      if (id) p.set('space', id);
      else p.delete('space');
      return p;
    });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (text !== q) writeQ(text);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (text) setText('');
      else inputRef.current?.blur();
    }
  }

  const state = searchTextState(q);
  const search = useSearch({ q, type, kinds: kindsForType(type), spaceId });
  const pages = useMemo(() => search.data?.pages ?? [], [search.data]);
  const total = pages[0]?.total_estimate ?? 0;
  const loaded = pages.reduce((n, p) => n + p.hits.length, 0);
  const statusText =
    state === 'ok' && !search.isPending && loaded > 0
      ? total === 1
        ? t('search.totalOne')
        : t('search.total', { count: total })
      : '';
  const spaceTitle = useMemo(() => {
    if (!spaceId) return null;
    for (const p of pages) {
      const hit = p.hits.find((h) => h.space_id === spaceId);
      if (hit) return hit.space_title;
    }
    return null;
  }, [pages, spaceId]);

  let body;
  if (state === 'short') {
    body = (
      <EmptyState
        icon={<Search className="size-6" aria-hidden="true" />}
        title={t('search.hint.title')}
        body={t('search.hint.body')}
      />
    );
  } else if (state === 'long') {
    body = <p className="text-sm text-danger">{t('search.tooLong')}</p>;
  } else if (search.isPending) {
    body = (
      <div aria-hidden="true" className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-surface-2" />
        ))}
      </div>
    );
  } else if (search.isError && pages.length === 0) {
    body = (
      <LoadError
        message={errorMessage(search.error)}
        onRetry={() => void search.refetch()}
        retrying={search.isFetching}
      />
    );
  } else if (loaded === 0) {
    body = (
      <EmptyState
        icon={<SearchX className="size-6" aria-hidden="true" />}
        title={t('search.empty.title')}
        body={spaceId ? t('search.empty.inSpace') : t('search.empty.body')}
      />
    );
  } else {
    body = (
      <>
        <ResultGroups
          pages={pages}
          q={q}
          onOnlySpace={(hit) => setSpace(hit.space_id)}
          showSpaceAction={spaceId === null}
        />
        {search.hasNextPage ? (
          <div className="flex justify-center">
            <Button
              variant="secondary"
              loading={search.isFetchingNextPage}
              onClick={() => void search.fetchNextPage()}
            >
              {t('search.loadMore')}
            </Button>
          </div>
        ) : (
          loaded < total && (
            <p className="text-center text-sm text-muted">{t('search.limitReached')}</p>
          )
        )}
        {search.isFetchNextPageError && (
          <p role="alert" className="text-center text-sm text-danger">
            {errorMessage(search.error)}
          </p>
        )}
      </>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-semibold text-text">{t('search.title')}</h1>

      <form role="search" onSubmit={onSubmit} className="flex flex-col gap-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            id={SEARCH_INPUT_ID}
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            aria-label={t('search.input')}
            placeholder={t('search.placeholder')}
            className={cx(inputClass, 'sv-search-input h-11 pl-9 pr-12')}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
          />
          {text && (
            <div className="absolute inset-y-0 right-0 flex items-center sm:right-1">
              <IconButton
                label={t('search.clear')}
                size="sm"
                icon={<X className="size-4" aria-hidden="true" />}
                onClick={() => {
                  setText('');
                  writeQ('');
                  inputRef.current?.focus();
                }}
              />
            </div>
          )}
        </div>

        <div
          role="group"
          aria-label={t('search.typeLabel')}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        >
          {SEARCH_TYPES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={type === value}
              onClick={() => setType(value)}
              className={cx(
                'h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors sm:h-9',
                type === value
                  ? 'border-accent bg-accent text-accent-fg'
                  : 'border-border bg-surface text-muted hover:bg-surface-2 hover:text-text',
              )}
            >
              {t(TYPE_LABEL[value])}
            </button>
          ))}
        </div>

        {spaceId && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-full border border-border bg-surface-2 pl-3 text-sm text-text sm:min-h-9">
              <span className="min-w-0 truncate">
                {spaceTitle
                  ? t('search.inSpace', { space: spaceTitle })
                  : t('search.inSpaceUnknown')}
              </span>
              <IconButton
                label={t('search.inSpaceClear')}
                size="sm"
                icon={<X className="size-4" aria-hidden="true" />}
                onClick={() => setSpace(null)}
              />
            </span>
          </div>
        )}
      </form>

      <section aria-label={t('search.results')} aria-busy={search.isFetching || undefined}>
        {/* Vùng live luôn gắn sẵn, chỉ đổi chữ: vùng chèn cùng lúc với nội dung thường không được
            trình đọc màn hình đọc lên. */}
        <p role="status" className={statusText ? 'mb-3 text-sm text-muted' : 'sr-only'}>
          {statusText}
        </p>
        {body}
      </section>
    </div>
  );
}
