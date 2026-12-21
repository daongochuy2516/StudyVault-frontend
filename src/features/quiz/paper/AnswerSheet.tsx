import { useMemo } from 'react';
import { t } from '../../../i18n/t';
import { answer, check, grade, isLocked, select, type GradeResult, type Session } from '../engine';
import { isKeyed, type PlayerQuestion, type PlayerQuiz } from '../types';
import { AnswerRow } from './AnswerRow';
import { questionLabel, questionPage, sheetGroups } from './paperSession';

export interface AnswerSheetProps {
  quiz: PlayerQuiz;
  session: Session;
  /** Câu theo id; xem lại bài thi chấm trên máy chủ: đã điền đáp án được mở. */
  questionsById: ReadonlyMap<string, PlayerQuestion>;
  /** `play`: đang làm (thi hoặc luyện tập theo phiên); `review`: sau khi nộp, chỉ đọc. */
  mode: 'play' | 'review';
  /**
   * Xem lại: kết quả từng câu (luyện tập; bài thi khi công tắc bật). null = không có chi tiết (công
   * tắc tắt): chỉ hiện lựa chọn của người học, không đúng / sai, không đáp án.
   */
  results?: Readonly<Record<string, GradeResult>> | null;
  onChange?: (fn: (s: Session) => Session) => void;
  /** Bấm "tr. N": trình xem PDF nhảy tới trang đó. */
  onPage?: (page: number) => void;
}

/**
 * Phiếu trả lời của đề PDF: các câu theo thứ tự đề, chia theo phần (khi có nhiều phần). Đang làm thì
 * tô ô; luyện tập thì câu đã chấm hiện đúng / sai; xem lại thì hiện lựa chọn, và đáp án đúng + giải
 * thích chỉ khi được mở.
 */
export function AnswerSheet({
  quiz,
  session,
  questionsById,
  mode,
  results = null,
  onChange,
  onPage,
}: AnswerSheetProps) {
  const groups = useMemo(
    () => sheetGroups(quiz, session.questionOrder, t('quiz.untitledSection')),
    [quiz, session.questionOrder],
  );
  const practice = session.config.mode === 'practice';

  return (
    <section aria-labelledby="paper-sheet-title" className="space-y-3">
      <div className="space-y-1">
        <h2 id="paper-sheet-title" className="text-lg font-semibold">
          {t('paperExam.sheet.title')}
        </h2>
        {mode === 'play' && (
          <p className="hidden text-xs text-muted sm:block">{t('paperExam.sheet.keyboardHint')}</p>
        )}
      </div>
      {groups.map((g) => (
        <div key={g.sectionId} className="space-y-1.5">
          {g.title && <h3 className="text-sm font-semibold text-muted">{g.title}</h3>}
          <ol className="space-y-1.5">
            {g.questions.map((base) => {
              const q = questionsById.get(base.id) ?? base;
              const choice = Object.hasOwn(session.answers, q.id)
                ? session.answers[q.id]
                : undefined;
              let locked = false;
              let result: GradeResult | null = null;
              let showKey = false;
              if (mode === 'review') {
                locked = true;
                result = results ? (results[q.id] ?? null) : null;
                showKey = results !== null && isKeyed(q);
              } else if (practice && isLocked(session, q.id)) {
                locked = true;
                result = isKeyed(q) ? grade(q, choice) : null;
                showKey = isKeyed(q);
              }
              const editable = mode === 'play' && !locked && onChange !== undefined;
              return (
                <AnswerRow
                  key={q.id}
                  question={q}
                  label={questionLabel(q)}
                  page={questionPage(q)}
                  choice={choice}
                  locked={locked}
                  result={result}
                  showKey={showKey}
                  onPage={onPage}
                  onSelect={editable ? (id) => onChange((s) => select(s, q, id)) : undefined}
                  onText={editable ? (text) => onChange((s) => answer(s, q.id, text)) : undefined}
                  onCheck={editable && practice ? () => onChange((s) => check(s, q.id)) : undefined}
                />
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}
