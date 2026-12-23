import { Info, TriangleAlert } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { errorMessage } from '../../../api/errors';
import { useQuizMutations } from '../../../api/quizzes';
import { Button, Radio, RadioGroup, Switch, TextField, useNotify } from '../../../components/ui';
import type { TranslationKey } from '../../../i18n/vi';
import { t } from '../../../i18n/t';
import { defaultExamAccountsOnly, modesOfKind, quizKind, type QuizKind } from '../../quiz/policy';
import { fixedTimeMin } from '../../quiz/setup';
import type { QuizSettings } from '../../quiz/types';

/** Khớp quiz_settings_clean (007_quizzes.sql, 023_exam_grading.sql). */
export const MAX_TIME_MIN = 600;
export const MAX_DEFAULT_COUNT = 2000;

/**
 * Bản vá gửi save_quiz_settings. `examAccountsOnly: null` = bỏ khoá đã lưu, quay về mặc định theo
 * chế độ (023 quiz_settings_clean xoá khoá khi giá trị là null).
 */
type SettingsPatch = Omit<Partial<QuizSettings>, 'examAccountsOnly'> & {
  examAccountsOnly?: boolean | null;
};

/**
 * Giá trị gửi cho `examAccountsOnly`: chỉ ghi rõ khi khác mặc định của chế độ, còn lại gửi null để
 * xoá khoá cũ. Ghi rõ cả giá trị trùng mặc định sẽ "ghim" nó: quiz "cả hai" lưu false, sau này đổi
 * sang chỉ thi bằng đường khác (đề PDF, SQL) thì vẫn mở cho khách, trái mặc định chỉ tài khoản.
 * Quiz chỉ luyện tập không có thi: luôn xoá.
 */
export function accountsOnlyPatch(kind: QuizKind, accountsOnly: boolean): boolean | null {
  if (kind === 'practice') return null;
  return accountsOnly === defaultExamAccountsOnly(modesOfKind(kind)) ? null : accountsOnly;
}

interface SettingsDraft {
  kind: QuizKind;
  time: string;
  /** Cố định thời gian thi (D-68); tắt = người học tự chọn. */
  timeLocked: boolean;
  count: string;
  showExplanationInExam: boolean;
  examAccountsOnly: boolean;
  openBank: boolean;
  /** Người soạn đã tự bấm công tắc "Chỉ tài khoản được thi" trong bản nháp này. */
  accountsTouched: boolean;
}

/**
 * Giá trị `examAccountsOnly` server đang dùng: ghi rõ thì theo nó, không thì suy theo chế độ
 * (khớp `quiz_guest_allowed` của 023; get_quiz_content `edit` luôn gửi giá trị đã suy ra).
 */
function accountsOnlyOf(s: QuizSettings): boolean {
  return s.examAccountsOnly ?? defaultExamAccountsOnly(s.modes);
}

function toDraft(s: QuizSettings): SettingsDraft {
  return {
    kind: quizKind(s),
    time: s.defaultTimeMin === null ? '' : String(s.defaultTimeMin),
    timeLocked: fixedTimeMin(s) !== null,
    count: s.defaultCount === null ? '' : String(s.defaultCount),
    showExplanationInExam: s.showExplanationInExam,
    examAccountsOnly: accountsOnlyOf(s),
    openBank: s.openBank ?? false,
    accountsTouched: false,
  };
}

function parseLimit(value: string, max: number): number | null | 'invalid' {
  const v = value.trim();
  if (v === '') return null;
  if (!/^\d+$/.test(v)) return 'invalid';
  const n = Number(v);
  return n >= 1 && n <= max ? n : 'invalid';
}

/** Thứ tự hiện trong nhóm chọn: mặc định (cả hai) đứng đầu. */
const KINDS: readonly QuizKind[] = ['both', 'practice', 'exam'];

const KIND_LABEL: Record<QuizKind, TranslationKey> = {
  both: 'quizAdmin.settings.kind.both',
  practice: 'quizAdmin.settings.kind.practice',
  exam: 'quizAdmin.settings.kind.exam',
};

const KIND_HINT: Record<QuizKind, TranslationKey> = {
  both: 'quizAdmin.settings.kind.bothHint',
  practice: 'quizAdmin.settings.kind.practiceHint',
  exam: 'quizAdmin.settings.kind.examHint',
};

const OPEN_BANK_HINT: Record<QuizKind, TranslationKey> = {
  both: 'quizAdmin.settings.openBankHint',
  practice: 'quizAdmin.settings.openBankPracticeOnly',
  exam: 'quizAdmin.settings.openBankExamOnly',
};

/**
 * Tab Cài đặt (P2-53, D-51). Chế độ của quiz là một lựa chọn: cả hai (mặc định) / chỉ luyện tập /
 * chỉ thi thử, lưu thành `settings.modes`. Postgres chặn theo chế độ (get_quiz_content `practice`
 * từ chối quiz chỉ thi; start_exam / submit_exam từ chối quiz chỉ luyện tập); ở đây chỉ chọn.
 * Cha đổi `key` khi cài đặt trên server đổi để bản nháp khởi tạo lại (sau khi lưu, hoặc người khác
 * sửa).
 */
export function SettingsTab({ itemId, settings }: { itemId: string; settings: QuizSettings }) {
  const notify = useNotify();
  const { saveSettings } = useQuizMutations(itemId);
  const [initial] = useState(() => toDraft(settings));
  const [draft, setDraft] = useState(initial);
  const kindLabelId = useId();
  const timeModeLabelId = useId();

  const time = parseLimit(draft.time, MAX_TIME_MIN);
  const count = parseLimit(draft.count, MAX_DEFAULT_COUNT);
  const countError =
    count === 'invalid' ? t('quizAdmin.settings.range', { max: MAX_DEFAULT_COUNT }) : null;
  const hasExam = draft.kind !== 'practice';
  const timeLocked = hasExam && draft.timeLocked;
  let timeError: string | null = null;
  if (timeLocked && (time === 'invalid' || time === null))
    timeError = t('quizAdmin.settings.timeRequired', { max: MAX_TIME_MIN });
  else if (time === 'invalid') timeError = t('quizAdmin.settings.range', { max: MAX_TIME_MIN });
  // Chỉ luyện tập: kho luôn mở; chỉ thi: luôn kín. Công tắc chỉ có tác dụng với quiz cả hai.
  const openBank = draft.kind === 'both' && draft.openBank;
  // So theo giá trị sẽ lưu ("030" = "30"), không theo chữ trong ô: sau khi lưu, cài đặt server không
  // đổi thì cha không đổi key, bản nháp phải tự hết "chưa lưu". Quiz chỉ luyện tập không có thi nên
  // "Chỉ tài khoản được thi" không tính (công tắc ẩn, không gửi).
  const dirty =
    draft.kind !== quizKind(settings) ||
    time !== settings.defaultTimeMin ||
    (hasExam && timeLocked !== (fixedTimeMin(settings) !== null)) ||
    count !== settings.defaultCount ||
    draft.showExplanationInExam !== settings.showExplanationInExam ||
    (draft.kind === 'both' && openBank !== (settings.openBank ?? false)) ||
    (hasExam && draft.examAccountsOnly !== accountsOnlyOf(settings));
  const invalid = Boolean(timeError || countError);

  const setKind = (kind: QuizKind) =>
    setDraft((d) => ({
      ...d,
      kind,
      // Chưa tự bấm công tắc: theo mặc định của chế độ mới (chỉ thi → chỉ tài khoản, chủ dự án
      // 2026-12-21); quay về chế độ ban đầu thì lấy lại giá trị đang lưu.
      examAccountsOnly: d.accountsTouched
        ? d.examAccountsOnly
        : kind === initial.kind
          ? initial.examAccountsOnly
          : defaultExamAccountsOnly(modesOfKind(kind)),
    }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (invalid || !dirty || time === 'invalid' || count === 'invalid') return;
    const next: SettingsPatch = {
      modes: modesOfKind(draft.kind),
      defaultTimeMin: time,
      timeLocked,
      defaultCount: count,
      showExplanationInExam: draft.showExplanationInExam,
      examAccountsOnly: accountsOnlyPatch(draft.kind, draft.examAccountsOnly),
      openBank,
    };
    try {
      // saveQuizSettings (api/quizzes.ts) khai báo Partial<QuizSettings>, chưa có null; RPC nhận null.
      await saveSettings.mutateAsync(next as Partial<QuizSettings>);
      notify.success(t('admin.saved'));
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-xl flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span id={kindLabelId} className="text-sm font-medium text-text">
          {t('quizAdmin.settings.modes')}
        </span>
        <RadioGroup aria-labelledby={kindLabelId} value={draft.kind} onChange={setKind}>
          {KINDS.map((kind) => (
            <Radio
              key={kind}
              value={kind}
              label={t(KIND_LABEL[kind])}
              description={t(KIND_HINT[kind])}
            />
          ))}
        </RadioGroup>
        {draft.kind === 'both' && (
          <p
            role="note"
            className="flex items-start gap-2 rounded-lg bg-accent-soft p-3 text-sm text-text"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            {t('quizAdmin.settings.bothNote')}
          </p>
        )}
        {draft.kind === 'exam' && initial.kind !== 'exam' && (
          // Quiz từng cho luyện tập: đáp án đã gửi tới máy người học (bộ nhớ ngoại tuyến tới 30 ngày)
          // và họ đã xem qua Luyện tập; đổi sang chỉ thi không thu hồi được.
          <p
            role="note"
            className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 p-3 text-sm text-text"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            {t('quizAdmin.settings.examSwitchNote')}
          </p>
        )}
      </div>
      {hasExam && (
        <div className="flex flex-col gap-2">
          <span id={timeModeLabelId} className="text-sm font-medium text-text">
            {t('quizAdmin.settings.timeMode')}
          </span>
          <RadioGroup
            aria-labelledby={timeModeLabelId}
            value={draft.timeLocked ? 'fixed' : 'custom'}
            onChange={(v: 'custom' | 'fixed') =>
              setDraft((d) => ({ ...d, timeLocked: v === 'fixed' }))
            }
          >
            <Radio
              value="custom"
              label={t('quizAdmin.settings.timeMode.custom')}
              description={t('quizAdmin.settings.timeMode.customHint')}
            />
            <Radio
              value="fixed"
              label={t('quizAdmin.settings.timeMode.fixed')}
              description={t('quizAdmin.settings.timeMode.fixedHint')}
            />
          </RadioGroup>
        </div>
      )}
      <TextField
        label={t(timeLocked ? 'quizAdmin.settings.timeFixed' : 'quizAdmin.settings.time')}
        hint={t(timeLocked ? 'quizAdmin.settings.timeFixedHint' : 'quizAdmin.settings.timeHint')}
        inputMode="numeric"
        value={draft.time}
        onChange={(e) => setDraft((d) => ({ ...d, time: e.target.value.replace(/[^\d]/g, '') }))}
        maxLength={4}
        error={timeError}
      />
      <TextField
        label={t('quizAdmin.settings.count')}
        hint={t('quizAdmin.settings.countHint')}
        inputMode="numeric"
        value={draft.count}
        onChange={(e) => setDraft((d) => ({ ...d, count: e.target.value.replace(/[^\d]/g, '') }))}
        maxLength={4}
        error={countError}
      />
      <Switch
        checked={draft.showExplanationInExam}
        onChange={(on) => setDraft((d) => ({ ...d, showExplanationInExam: on }))}
        disabled={!hasExam}
        label={t('quizAdmin.settings.showExplanation')}
        description={t(
          hasExam
            ? 'quizAdmin.settings.showExplanationHint'
            : 'quizAdmin.settings.showExplanationPracticeOnly',
        )}
      />
      <Switch
        checked={draft.kind === 'practice' || openBank}
        onChange={(on) => setDraft((d) => ({ ...d, openBank: on }))}
        disabled={draft.kind !== 'both'}
        label={t('quizAdmin.settings.openBank')}
        description={t(OPEN_BANK_HINT[draft.kind])}
      />
      {hasExam && (
        <Switch
          checked={draft.examAccountsOnly}
          onChange={(on) =>
            setDraft((d) => ({ ...d, examAccountsOnly: on, accountsTouched: true }))
          }
          label={t('quizAdmin.settings.accountsOnly')}
          description={t('quizAdmin.settings.accountsOnlyHint')}
        />
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button
          variant="secondary"
          onClick={() => setDraft(initial)}
          disabled={!dirty || saveSettings.isPending}
        >
          {t('admin.action.discard')}
        </Button>
        <Button type="submit" loading={saveSettings.isPending} disabled={!dirty || invalid}>
          {t('admin.action.save')}
        </Button>
      </div>
    </form>
  );
}
