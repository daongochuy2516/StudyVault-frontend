import { useState } from 'react';
import { Badge, Spinner } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { ImportPayload, QuizData } from '../../quiz/types';
import type { WizardTarget } from './draft';
import { appendClashes } from './saveModes';
import { TargetFields } from './TargetFields';

export interface SectionComparison {
  key: string;
  title: string;
  incoming: number;
  /** Số câu của phần cùng key trong quiz đích; null = phần mới. */
  existing: number | null;
  /** Số câu trùng số với câu đang có của phần cùng key ("Thêm vào" sẽ bị từ chối). */
  clashes: number;
}

/** Số câu theo phần: dữ liệu dán so với quiz đích (P3-16). */
export function compareSections(payload: ImportPayload, quiz: QuizData): SectionComparison[] {
  const counts = new Map<string, number>();
  for (const q of quiz.questions) counts.set(q.section_id, (counts.get(q.section_id) ?? 0) + 1);
  const byKey = new Map(quiz.sections.map((s) => [s.key, counts.get(s.id) ?? 0]));
  const clashes = new Map(appendClashes(payload, quiz).map((c) => [c.key, c.count]));
  return payload.sections.map((s) => ({
    key: s.key,
    title: s.title,
    incoming: s.questions.length,
    existing: byKey.get(s.key) ?? null,
    clashes: clashes.get(s.key) ?? 0,
  }));
}

export interface ComparePanelProps {
  payload: ImportPayload | null;
  target: WizardTarget;
  onTarget: (patch: Partial<WizardTarget>) => void;
  quiz: QuizData | undefined;
  quizLoading: boolean;
  /** Số câu trùng đề với quiz đích (W_DUP_STEM existing). */
  duplicateCount: number;
}

export function ComparePanel({
  payload,
  target,
  onTarget,
  quiz,
  quizLoading,
  duplicateCount,
}: ComparePanelProps) {
  const rows = payload && quiz ? compareSections(payload, quiz) : [];
  // Chỉ mở sẵn lúc đầu (chưa chọn không gian); sau đó để người dùng tự đóng / mở.
  const [initiallyOpen] = useState(!target.spaceId);
  return (
    <section
      aria-labelledby="import-compare-title"
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
    >
      <h4 id="import-compare-title" className="text-base font-semibold text-text">
        {t('import.compare.title')}
      </h4>
      <details className="rounded-lg border border-border" open={initiallyOpen}>
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm text-text sm:min-h-9">
          {t('import.compare.pickTarget')}
        </summary>
        <div className="border-t border-border p-3">
          <TargetFields target={target} onChange={onTarget} />
        </div>
      </details>

      {target.kind === 'new' ? (
        <p className="text-sm text-muted">{t('import.compare.newQuiz')}</p>
      ) : !target.itemId ? (
        <p className="text-sm text-muted">{t('import.compare.noTarget')}</p>
      ) : quizLoading ? (
        <p className="inline-flex items-center gap-2 text-sm text-muted" role="status">
          <Spinner size="sm" />
          {t('import.target.loading')}
        </p>
      ) : quiz ? (
        <>
          <p className="text-sm text-text">
            {t('import.compare.summary', {
              existing: formatCount(quiz.questions.length),
              duplicates: formatCount(duplicateCount),
            })}
          </p>
          {rows.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm">
              {rows.map((r) => (
                <li key={r.key} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 break-words text-text">{r.title}</span>
                  <span className="font-mono text-xs text-muted">{r.key}</span>
                  <span className="text-xs text-muted">
                    {r.existing === null
                      ? t('import.compare.incoming', { count: formatCount(r.incoming) })
                      : t('import.compare.incomingExisting', {
                          count: formatCount(r.incoming),
                          existing: formatCount(r.existing),
                        })}
                  </span>
                  <Badge tone={r.existing === null ? 'success' : 'neutral'}>
                    {t(
                      r.existing === null
                        ? 'quizAdmin.io.sectionNew'
                        : 'quizAdmin.io.sectionExisting',
                    )}
                  </Badge>
                  {r.clashes > 0 && (
                    <Badge tone="warning">
                      {t('import.compare.clashes', { count: formatCount(r.clashes) })}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="text-sm text-danger">{t('import.compare.loadFailed')}</p>
      )}
    </section>
  );
}
