import { ArrowRight, FileText, FolderOpen, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { OnboardingGoal, OnboardingGoalId } from '../../../ai/onboarding';
import { useAdminSpaces } from '../../../api/spaces';
import { ButtonLink, Field, Select } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import {
  PAPER_IMPORT_PATH,
  SPACES_PATH,
  goalHref,
  goalTitleKey,
  spaceItemsHref,
  wizardPasteHref,
} from './routes';

const arrow = <ArrowRight className="size-4" aria-hidden="true" />;

/** Bước 4: đưa kết quả của AI về đúng chỗ (wizard, trình nhập đề PDF, mục PDF). */
export function NextStep({ goal }: { goal: OnboardingGoal }) {
  switch (goal.next) {
    case 'wizard':
      return (
        <NextCard body="onboarding.next.wizard">
          <ButtonLink to={wizardPasteHref(goal.template.id)} icon={arrow}>
            {t('onboarding.next.wizardCta')}
          </ButtonLink>
        </NextCard>
      );
    case 'paper':
      return (
        <NextCard
          body={goal.id === 'pdf-exam' ? 'onboarding.next.paperExam' : 'onboarding.next.paper'}
        >
          <ButtonLink
            to={PAPER_IMPORT_PATH}
            icon={<FileText className="size-4" aria-hidden="true" />}
          >
            {t('onboarding.next.paperCta')}
          </ButtonLink>
        </NextCard>
      );
    case 'pdf-item':
      return <PdfItemNext />;
  }
}

function NextCard({ body, children }: { body: TranslationKey; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <p className="text-sm text-text">{t(body)}</p>
      <div className="flex flex-wrap items-end gap-2">{children}</div>
    </div>
  );
}

/** Mục PDF tạo trong tab Mục của một không gian: chọn không gian rồi mở tab đó. */
function PdfItemNext() {
  const spaces = useAdminSpaces();
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const options = (spaces.data ?? []).map((s) => ({
    value: s.id,
    label: s.title,
    description: `/s/${s.slug}`,
  }));
  return (
    <NextCard body="onboarding.next.pdfItem">
      {options.length > 0 && (
        <>
          <Field label={t('onboarding.next.space')} className="w-full max-w-sm">
            {(c) => (
              <Select<string>
                {...c}
                options={options}
                value={spaceId}
                onChange={setSpaceId}
                placeholder={t('onboarding.next.pickSpace')}
              />
            )}
          </Field>
          {spaceId && (
            <ButtonLink to={spaceItemsHref(spaceId)} icon={arrow}>
              {t('onboarding.next.pdfItemCta')}
            </ButtonLink>
          )}
        </>
      )}
      <ButtonLink
        to={SPACES_PATH}
        variant="secondary"
        icon={<FolderOpen className="size-4" aria-hidden="true" />}
      >
        {t('onboarding.next.allSpaces')}
      </ButtonLink>
    </NextCard>
  );
}

/** AI không tạo được file PDF (trả "KHÔNG TẠO ĐƯỢC PDF"): gợi ý mục tiêu nhập thẳng vào web. */
export function FallbackHint({ fallback }: { fallback: OnboardingGoalId }) {
  const goal = t(goalTitleKey(fallback));
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-warning/40 bg-warning/10 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-text">
        <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden="true" />
        {t('onboarding.fallback.title')}
      </p>
      <p className="text-sm text-text">{t('onboarding.fallback.body', { goal })}</p>
      <Link
        to={goalHref(fallback)}
        replace
        className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-accent underline-offset-2 hover:underline sm:min-h-0"
      >
        {t('onboarding.fallback.cta', { goal })}
        {arrow}
      </Link>
    </div>
  );
}
