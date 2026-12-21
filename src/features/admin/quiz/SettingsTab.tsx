import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../../api/errors';
import { useQuizMutations } from '../../../api/quizzes';
import { Button, Checkbox, Switch, TextField, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { QuizMode, QuizSettings } from '../../quiz/types';

/** Khớp quiz_settings_clean (007_quizzes.sql). */
export const MAX_TIME_MIN = 600;
export const MAX_DEFAULT_COUNT = 2000;

interface SettingsDraft {
  modes: QuizMode[];
  time: string;
  count: string;
  showExplanationInExam: boolean;
}

function toDraft(s: QuizSettings): SettingsDraft {
  return {
    modes: [...s.modes],
    time: s.defaultTimeMin === null ? '' : String(s.defaultTimeMin),
    count: s.defaultCount === null ? '' : String(s.defaultCount),
    showExplanationInExam: s.showExplanationInExam,
  };
}

function parseLimit(value: string, max: number): number | null | 'invalid' {
  const v = value.trim();
  if (v === '') return null;
  if (!/^\d+$/.test(v)) return 'invalid';
  const n = Number(v);
  return n >= 1 && n <= max ? n : 'invalid';
}

const MODES: readonly QuizMode[] = ['practice', 'exam'];

/**
 * Tab Cài đặt (P2-53). Cha đổi `key` khi cài đặt trên server đổi để bản nháp khởi tạo lại
 * (sau khi lưu, hoặc người khác sửa).
 */
export function SettingsTab({ itemId, settings }: { itemId: string; settings: QuizSettings }) {
  const notify = useNotify();
  const { saveSettings } = useQuizMutations(itemId);
  const [initial] = useState(() => toDraft(settings));
  const [draft, setDraft] = useState(initial);

  const time = parseLimit(draft.time, MAX_TIME_MIN);
  const count = parseLimit(draft.count, MAX_DEFAULT_COUNT);
  const modesError = draft.modes.length === 0 ? t('quizAdmin.settings.modesRequired') : null;
  const timeError =
    time === 'invalid' ? t('quizAdmin.settings.range', { max: MAX_TIME_MIN }) : null;
  const countError =
    count === 'invalid' ? t('quizAdmin.settings.range', { max: MAX_DEFAULT_COUNT }) : null;
  // So theo giá trị sẽ lưu ("030" = "30"), không theo chữ trong ô: sau khi lưu, cài đặt server không
  // đổi thì cha không đổi key, bản nháp phải tự hết "chưa lưu".
  const dirty =
    [...draft.modes].sort().join() !== [...settings.modes].sort().join() ||
    time !== settings.defaultTimeMin ||
    count !== settings.defaultCount ||
    draft.showExplanationInExam !== settings.showExplanationInExam;
  const invalid = Boolean(modesError || timeError || countError);

  const toggleMode = (mode: QuizMode, on: boolean) =>
    setDraft((d) => ({
      ...d,
      // Giữ thứ tự cố định practice → exam.
      modes: MODES.filter((m) => (m === mode ? on : d.modes.includes(m))),
    }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (invalid || !dirty || time === 'invalid' || count === 'invalid') return;
    try {
      await saveSettings.mutateAsync({
        modes: draft.modes,
        defaultTimeMin: time,
        defaultCount: count,
        showExplanationInExam: draft.showExplanationInExam,
      });
      notify.success(t('admin.saved'));
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-xl flex-col gap-5">
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium text-text">
          {t('quizAdmin.settings.modes')}
        </legend>
        <Checkbox
          checked={draft.modes.includes('practice')}
          onChange={(on) => toggleMode('practice', on)}
          label={t('quizAdmin.settings.practice')}
          description={t('quizAdmin.settings.practiceHint')}
        />
        <Checkbox
          checked={draft.modes.includes('exam')}
          onChange={(on) => toggleMode('exam', on)}
          label={t('quizAdmin.settings.exam')}
          description={t('quizAdmin.settings.examHint')}
        />
        {modesError && (
          <p className="text-sm text-danger" role="alert">
            {modesError}
          </p>
        )}
      </fieldset>
      <TextField
        label={t('quizAdmin.settings.time')}
        hint={t('quizAdmin.settings.timeHint')}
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
        label={t('quizAdmin.settings.showExplanation')}
        description={t('quizAdmin.settings.showExplanationHint')}
      />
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
