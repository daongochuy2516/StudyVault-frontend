import { RotateCcw, Save, TriangleExclamationPoint } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useBlocker, useSearchParams } from 'react-router';
import {
  ALL_TEMPLATES,
  checkOverride,
  diffLines,
  findTemplate,
  isOutdated,
  OVERRIDE_MAX_CHARS,
  overridesById,
  placeholdersIn,
  placeholdersOf,
  REQUIRED_PLACEHOLDER,
  type OverrideCheck,
  type PromptOverride,
  type PromptTemplate,
  type TemplateOutput,
} from '../../../ai';
import { errorMessage } from '../../../api/errors';
import {
  useDeletePromptOverride,
  usePromptOverrides,
  useSavePromptOverride,
} from '../../../api/prompts';
import {
  Badge,
  Button,
  ConfirmDialog,
  cx,
  LoadError,
  PageSkeleton,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatCount } from '../../../lib/format';
import { formatWhen } from '../quiz/ImportHistoryPanel';
import { PageHeader } from '../people/PageHeader';

// Trang /admin/prompts (P6-08, D-37): admin sửa thân các mẫu "Nhập bằng AI". Mẫu đang chọn và chế độ
// xem nằm trên URL (?t=<id>&view=edit|preview|diff). Bản nháp giữ theo từng mẫu trong state trang.

export type PromptView = 'edit' | 'preview' | 'diff';
const VIEWS: readonly PromptView[] = ['edit', 'preview', 'diff'];
const VIEW_KEY: Record<PromptView, TranslationKey> = {
  edit: 'prompts.tab.edit',
  preview: 'prompts.tab.preview',
  diff: 'prompts.tab.diff',
};
const GROUPS: readonly TemplateOutput[] = ['svqf', 'svlf'];

export type PromptStatus = 'default' | 'overridden' | 'outdated' | 'invalid';

/** Trạng thái mẫu so với bản ghi đè đang lưu. */
export function promptStatus(
  template: PromptTemplate,
  override: PromptOverride | undefined,
): PromptStatus {
  if (!override) return 'default';
  if (!checkOverride(template, override.body).ok) return 'invalid';
  if (isOutdated(template, override)) return 'outdated';
  return 'overridden';
}

const STATUS_KEY: Record<PromptStatus, TranslationKey> = {
  default: 'prompts.status.default',
  overridden: 'prompts.status.overridden',
  outdated: 'prompts.status.outdated',
  invalid: 'prompts.status.invalid',
};

const STATUS_TONE = {
  default: 'neutral',
  overridden: 'accent',
  outdated: 'warning',
  invalid: 'danger',
} as const;

function parseView(raw: string | null): PromptView {
  return VIEWS.includes(raw as PromptView) ? (raw as PromptView) : 'edit';
}

export default function PromptsPage() {
  const query = usePromptOverrides();

  let body;
  if (query.isPending) body = <PageSkeleton variant="detail" />;
  else if (query.isError)
    body = (
      <LoadError
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  else body = <PromptsWorkspace overrides={query.data} />;

  return (
    <div className="space-y-5">
      <PageHeader title={t('prompts.title')} subtitle={t('prompts.subtitle')} />
      {body}
    </div>
  );
}

function PromptsWorkspace({ overrides }: { overrides: readonly PromptOverride[] }) {
  const [params, setParams] = useSearchParams();
  const byId = useMemo(() => overridesById(overrides), [overrides]);
  const rawId = params.get('t');
  const template = rawId ? findTemplate(rawId) : ALL_TEMPLATES[0];
  const view = parseView(params.get('view'));
  // Bản nháp theo id mẫu; không có khoá = chưa sửa (hiện bản đang lưu / bản trong code).
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const baseOf = (tpl: PromptTemplate) => byId.get(tpl.id)?.body ?? tpl.body;
  const isDirty = (tpl: PromptTemplate) => tpl.id in drafts && drafts[tpl.id] !== baseOf(tpl);
  const anyDirty = ALL_TEMPLATES.some(isDirty);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      anyDirty && currentLocation.pathname !== nextLocation.pathname,
  );
  const leaving = useRef(false);
  useEffect(() => {
    if (!anyDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [anyDirty]);

  const select = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('t', id);
    setParams(next, { replace: true });
  };
  const setView = (v: PromptView) => {
    const next = new URLSearchParams(params);
    if (v === 'edit') next.delete('view');
    else next.set('view', v);
    if (template && !next.has('t')) next.set('t', template.id);
    setParams(next, { replace: true });
  };
  const setDraft = (id: string, value: string | null) =>
    setDrafts((prev) => {
      const next = { ...prev };
      if (value === null) delete next[id];
      else next[id] = value;
      return next;
    });

  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <nav aria-label={t('prompts.list')} className="flex flex-col gap-4">
        {GROUPS.map((group) => (
          <div key={group} className="flex flex-col gap-1">
            <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">
              {t(group === 'svqf' ? 'prompts.group.svqf' : 'prompts.group.svlf')}
            </h3>
            <ul className="flex flex-col gap-1">
              {ALL_TEMPLATES.filter((x) => x.output === group).map((x) => {
                const status = promptStatus(x, byId.get(x.id));
                const current = x.id === template?.id;
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => select(x.id)}
                      aria-current={current ? 'page' : undefined}
                      className={cx(
                        'flex min-h-11 w-full flex-col items-start gap-1 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                        current ? 'bg-accent-soft text-text' : 'text-text hover:bg-surface-2',
                      )}
                    >
                      <span className="font-medium">{x.title}</span>
                      <span className="flex flex-wrap items-center gap-1">
                        <Badge tone={STATUS_TONE[status]}>{t(STATUS_KEY[status])}</Badge>
                        {isDirty(x) && <Badge tone="warning">{t('prompts.unsavedShort')}</Badge>}
                        <span className="text-xs text-muted">
                          {t('prompts.version', { version: x.version })}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="min-w-0">
        {template ? (
          <TemplatePanel
            key={template.id}
            template={template}
            override={byId.get(template.id)}
            draft={drafts[template.id]}
            onDraft={(v) => setDraft(template.id, v)}
            view={view}
            onView={setView}
          />
        ) : (
          <p className="rounded-lg border border-border bg-surface p-4 text-sm text-muted">
            {t('prompts.notFound')}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onClose={() => {
          if (!leaving.current) blocker.reset?.();
          leaving.current = false;
        }}
        title={t('prompts.leaveTitle')}
        message={t('prompts.leaveBody')}
        confirmLabel={t('prompts.leaveConfirm')}
        cancelLabel={t('prompts.leaveStay')}
        danger
        onConfirm={() => {
          leaving.current = true;
          blocker.proceed?.();
        }}
      />
    </div>
  );
}

interface TemplatePanelProps {
  template: PromptTemplate;
  override: PromptOverride | undefined;
  draft: string | undefined;
  onDraft: (value: string | null) => void;
  view: PromptView;
  onView: (v: PromptView) => void;
}

function TemplatePanel({ template, override, draft, onDraft, view, onView }: TemplatePanelProps) {
  const notify = useNotify();
  const save = useSavePromptOverride();
  const remove = useDeletePromptOverride();
  const [resetOpen, setResetOpen] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const base = override?.body ?? template.body;
  const value = draft ?? base;
  const dirty = value !== base;
  const check = checkOverride(template, value);
  const status = promptStatus(template, override);
  // Lưu khi có đổi; bản lưu cũ hơn code thì lưu lại (không đổi chữ) cũng được, để ghi version mới.
  const canSave = check.ok && (dirty || status === 'outdated' || status === 'invalid');
  const equalsCode = value === template.body;

  const doSave = () =>
    save.mutate(
      { templateId: template.id, body: value, basedOnVersion: template.version },
      {
        onSuccess: () => {
          onDraft(null);
          notify.success(t('prompts.saved'));
        },
        onError: (err) => notify.error(errorMessage(err)),
      },
    );

  const doReset = async () => {
    try {
      await remove.mutateAsync(template.id);
      onDraft(null);
      notify.success(t('prompts.resetDone'));
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
  };

  const insert = (name: string) => {
    const el = textRef.current;
    const token = `{{${name}}}`;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    onDraft(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <section className="flex flex-col gap-4" aria-labelledby="prompt-title">
      <header className="flex flex-col gap-1">
        <h3 id="prompt-title" className="text-base font-semibold text-text">
          {template.title}{' '}
          <span className="text-sm font-normal text-muted">
            {t('prompts.version', { version: template.version })}
          </span>
        </h3>
        <p className="text-sm text-muted">{template.description}</p>
        {override?.updatedAt && (
          <p className="text-xs text-muted">
            {t('prompts.meta', { time: formatWhen(override.updatedAt) })}
          </p>
        )}
      </header>

      {status === 'outdated' && override && (
        <Notice>
          {t('prompts.outdated', { code: template.version, based: override.basedOnVersion })}
        </Notice>
      )}
      {status === 'invalid' && <Notice>{t('prompts.invalidStored')}</Notice>}

      <div role="group" aria-label={t('prompts.tabs')} className="flex flex-wrap gap-1">
        {VIEWS.map((v) => (
          <Button
            key={v}
            size="sm"
            variant={v === view ? 'secondary' : 'ghost'}
            aria-pressed={v === view}
            onClick={() => onView(v)}
          >
            {t(VIEW_KEY[v])}
          </Button>
        ))}
      </div>

      {view === 'edit' && (
        <EditView
          template={template}
          value={value}
          check={check}
          textRef={textRef}
          onChange={(v) => onDraft(v === base ? null : v)}
          onInsert={insert}
        />
      )}
      {view === 'preview' && <PreviewView template={template} value={value} ok={check.ok} />}
      {view === 'diff' && <DiffView template={template} value={value} />}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          icon={<Save className="size-4" aria-hidden="true" />}
          disabled={!canSave}
          loading={save.isPending}
          onClick={doSave}
        >
          {t('prompts.save')}
        </Button>
        {dirty && (
          <Button variant="ghost" onClick={() => onDraft(null)}>
            {t('prompts.revert')}
          </Button>
        )}
        {override && (
          <Button
            variant="ghost"
            icon={<RotateCcw className="size-4" aria-hidden="true" />}
            onClick={() => setResetOpen(true)}
          >
            {t('prompts.reset')}
          </Button>
        )}
        {dirty && <span className="text-sm text-warning">{t('prompts.unsaved')}</span>}
        {!override && equalsCode && !dirty && (
          <span className="text-sm text-muted">{t('prompts.diffSame')}</span>
        )}
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t('prompts.resetTitle')}
        message={t('prompts.resetBody', { name: template.title })}
        confirmLabel={t('prompts.resetConfirm')}
        danger
        onConfirm={doReset}
      />
    </section>
  );
}

function Notice({ children }: { children: string }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-text">
      <TriangleExclamationPoint
        className="mt-0.5 size-4 shrink-0 text-warning"
        aria-hidden="true"
      />
      <span>{children}</span>
    </p>
  );
}

/** Thông báo lỗi kiểm chỗ trống (rỗng = hợp lệ). */
export function checkMessages(check: OverrideCheck): string[] {
  const out: string[] = [];
  if (check.empty) out.push(t('prompts.error.empty'));
  if (check.tooLong) out.push(t('prompts.error.tooLong', { max: formatCount(OVERRIDE_MAX_CHARS) }));
  if (check.unknown.length > 0)
    out.push(t('prompts.error.unknown', { list: check.unknown.map((p) => `{{${p}}}`).join(', ') }));
  if (check.missingRequired)
    out.push(t('prompts.error.required', { name: `{{${check.missingRequired}}}` }));
  return out;
}

function EditView({
  template,
  value,
  check,
  textRef,
  onChange,
  onInsert,
}: {
  template: PromptTemplate;
  value: string;
  check: OverrideCheck;
  textRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (v: string) => void;
  onInsert: (name: string) => void;
}) {
  const used = new Set(placeholdersIn(value));
  const required = REQUIRED_PLACEHOLDER[template.output];
  const errors = checkMessages(check);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="prompt-body" className="text-sm font-medium text-text">
          {t('prompts.editor.label')}
        </label>
        <p id="prompt-body-hint" className="text-xs text-muted">
          {t('prompts.editor.hint')}
        </p>
        <textarea
          id="prompt-body"
          ref={textRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          rows={18}
          aria-invalid={!check.ok || undefined}
          aria-describedby={
            errors.length > 0 ? 'prompt-body-hint prompt-body-errors' : 'prompt-body-hint'
          }
          className="min-h-72 w-full resize-y rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-text focus:border-accent focus:outline-none"
        />
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
          <span>
            {t('prompts.chars', {
              count: formatCount(value.length),
              max: formatCount(OVERRIDE_MAX_CHARS),
            })}
          </span>
        </div>
        {errors.length > 0 && (
          <ul
            id="prompt-body-errors"
            className="flex flex-col gap-1 text-sm text-danger"
            role="alert"
          >
            {errors.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <h4 className="text-sm font-medium text-text">{t('prompts.placeholders')}</h4>
        <ul className="flex flex-wrap gap-1.5">
          {placeholdersOf(template).map((name) => (
            <li key={name}>
              <button
                type="button"
                onClick={() => onInsert(name)}
                data-tooltip={t('prompts.insert', { name: `{{${name}}}` })}
                aria-label={t('prompts.insert', { name: `{{${name}}}` })}
                className={cx(
                  'inline-flex min-h-11 items-center gap-1 rounded-md border px-2 font-mono text-xs sm:min-h-8',
                  used.has(name)
                    ? 'border-border bg-surface-2 text-text'
                    : 'border-dashed border-border text-muted',
                )}
              >
                {`{{${name}}}`}
                {name === required && (
                  <span className="font-sans text-danger">
                    · {t('prompts.placeholderRequired')}
                  </span>
                )}
                {!used.has(name) && name !== required && (
                  <span className="font-sans">· {t('prompts.placeholderUnused')}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function PreviewView({
  template,
  value,
  ok,
}: {
  template: PromptTemplate;
  value: string;
  ok: boolean;
}) {
  if (!ok) return <p className="text-sm text-danger">{t('prompts.previewInvalid')}</p>;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs text-muted">{t('prompts.previewHint')}</p>
      <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-surface-2 p-3 font-mono text-xs text-text">
        {template.render({}, value)}
      </pre>
    </div>
  );
}

function DiffView({ template, value }: { template: PromptTemplate; value: string }) {
  const lines = useMemo(() => diffLines(template.body, value), [template.body, value]);
  const add = lines.filter((l) => l.kind === 'add').length;
  const del = lines.filter((l) => l.kind === 'del').length;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs text-muted">{t('prompts.diffHint', { version: template.version })}</p>
      {add + del === 0 ? (
        <p className="text-sm text-muted">{t('prompts.diffSame')}</p>
      ) : (
        <>
          <p className="text-sm text-text">
            {t('prompts.diff.summary', { add: formatCount(add), del: formatCount(del) })}
          </p>
          <pre className="max-h-[32rem] overflow-auto rounded-lg border border-border bg-surface p-0 font-mono text-xs">
            {lines.map((l, i) => (
              <div
                key={i}
                className={cx(
                  'whitespace-pre-wrap break-words px-3',
                  l.kind === 'add' && 'bg-success/15 text-text',
                  l.kind === 'del' && 'bg-danger/15 text-muted line-through',
                  l.kind === 'same' && 'text-muted',
                )}
              >
                <span className="sr-only">
                  {l.kind === 'add'
                    ? t('prompts.diff.add')
                    : l.kind === 'del'
                      ? t('prompts.diff.del')
                      : ''}
                </span>
                <span aria-hidden="true" className="select-none pr-2">
                  {l.kind === 'add' ? '+' : l.kind === 'del' ? '−' : ' '}
                </span>
                {l.text || ' '}
              </div>
            ))}
          </pre>
        </>
      )}
    </div>
  );
}
