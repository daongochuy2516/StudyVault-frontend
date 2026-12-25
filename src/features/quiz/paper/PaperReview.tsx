import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ExamSignContext } from '../../../api/files';
import { t } from '../../../i18n/t';
import { liveStats, type Session, type Summary } from '../engine';
import type { PlayerQuestion, PlayerQuiz, QuizPaper } from '../types';
import { AnswerSheet } from './AnswerSheet';
import { PaperLayout } from './PaperLayout';
import { PaperPdf } from './PaperPdf';
import { usePaperPane } from './usePaperPane';

export interface PaperReviewProps {
  quiz: PlayerQuiz;
  paper: QuizPaper;
  title: string;
  session: Session;
  /** Câu theo id, đã điền đáp án được mở. */
  questionsById: ReadonlyMap<string, PlayerQuestion>;
  summary: Summary;
  exam: ExamSignContext | null;
  header: ReactNode;
}

/** Xem lại bài đã nộp của đề PDF: đề cạnh phiếu trả lời chỉ đọc. */
export function PaperReview({
  quiz,
  paper,
  title,
  session,
  questionsById,
  summary,
  exam,
  header,
}: PaperReviewProps) {
  const { pane, onPane, pageRequest, onPage } = usePaperPane('sheet');
  const stats = liveStats(session, quiz);
  return (
    <PaperLayout
      pane={pane}
      onPane={onPane}
      answered={stats.answered}
      total={stats.total}
      header={
        <div className="space-y-3">
          {header}
          {!summary.detail && (
            <p
              data-testid="quiz-explanations-hidden"
              className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm text-muted"
            >
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('examGrading.review.choicesOnly')}
            </p>
          )}
        </div>
      }
      pdf={<PaperPdf paper={paper} title={title} exam={exam} pageRequest={pageRequest} />}
      sheet={
        <AnswerSheet
          quiz={quiz}
          session={session}
          questionsById={questionsById}
          mode="review"
          results={summary.detail ? summary.results : null}
          onPage={onPage}
        />
      }
    />
  );
}
