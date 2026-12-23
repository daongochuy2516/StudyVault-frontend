import type { QuizData, QuizQuestion, QuestionBase, QuizShape } from '../types';
import { isKeyed } from '../types';
import { grade, type GradeResult } from './grade';
import { elapsedSec, type ExamGrade, type Session } from './session';

export interface SectionSummary {
  sectionId: string;
  title: string;
  total: number;
  correct: number;
  wrong: number;
  blank: number;
}

export interface Summary {
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  /** Phần trăm đúng, làm tròn số nguyên; 0 khi không có câu. */
  scorePct: number;
  durationSec: number;
  timedOut: boolean;
  /** Theo thứ tự làm bài. */
  correctIds: string[];
  wrongIds: string[];
  blankIds: string[];
  /** Kết quả từng câu (cho màn Xem lại lọc Đúng / Sai / Bỏ trống). */
  results: Record<string, GradeResult>;
  /** Theo thứ tự phần trong quiz; chỉ phần có câu trong phiên. */
  perSection: SectionSummary[];
  /**
   * Có đúng / sai từng câu không. Chấm trên máy và bài thi khi công tắc bật: true. Bài thi khi công
   * tắc tắt: false (chỉ có điểm; `results`, các danh sách id, `perSection` rỗng).
   */
  detail: boolean;
  /** Bài thi chấm trên máy chủ: nộp trễ (quá giờ + 2 phút). */
  late?: boolean;
  /** Bài thi bắt đầu lúc offline: thời gian do máy báo. */
  timeUnverified?: boolean;
  /** Bài thi cố định thời gian: server nộp thay lúc hết giờ. */
  autoSubmitted?: boolean;
}

/** Chấm cả phiên. Câu không còn trong quiz (bị xoá) bị bỏ qua. */
export function summarize(session: Session, quiz: QuizData, now: number = Date.now()): Summary {
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));
  const sections = new Map<string, SectionSummary>();
  for (const s of [...quiz.sections].sort((a, b) => a.sort_order - b.sort_order)) {
    sections.set(s.id, {
      sectionId: s.id,
      title: s.title,
      total: 0,
      correct: 0,
      wrong: 0,
      blank: 0,
    });
  }
  const results: Record<string, GradeResult> = {};
  const ids: Record<GradeResult, string[]> = { correct: [], wrong: [], blank: [] };

  for (const qid of session.questionOrder) {
    const q = byId.get(qid);
    if (!q) continue;
    const r = grade(q, session.answers[qid]);
    results[qid] = r;
    ids[r].push(qid);
    let sec = sections.get(q.section_id);
    if (!sec) {
      sec = { sectionId: q.section_id, title: '', total: 0, correct: 0, wrong: 0, blank: 0 };
      sections.set(q.section_id, sec);
    }
    sec.total++;
    sec[r]++;
  }

  const total = ids.correct.length + ids.wrong.length + ids.blank.length;
  return {
    total,
    correct: ids.correct.length,
    wrong: ids.wrong.length,
    blank: ids.blank.length,
    scorePct: scorePercent(ids.correct.length, total),
    durationSec: elapsedSec(session, now),
    timedOut: session.timedOut,
    correctIds: ids.correct,
    wrongIds: ids.wrong,
    blankIds: ids.blank,
    results,
    perSection: [...sections.values()].filter((s) => s.total > 0),
    detail: true,
  };
}

/** Làm tròn, nhưng 100 chỉ khi đúng hết và 0 chỉ khi không đúng câu nào (199/200 không hiện 100%). */
export function scorePercent(correct: number, total: number): number {
  if (total <= 0 || correct <= 0) return 0;
  if (correct >= total) return 100;
  return Math.min(99, Math.max(1, Math.round((correct / total) * 100)));
}

/**
 * Luyện tập (L22): câu vừa được chấm giữa hai phiên (chưa chấm ở `before`, đã chấm ở `after`),
 * chia đúng / sai để ghi tiến độ ngay, không đợi nộp bài. Bỏ trống / bỏ qua không tính.
 */
export function newlyGraded(
  before: Session,
  after: Session,
  questionsById: ReadonlyMap<string, QuestionBase & { answer: QuizQuestion['answer'] | null }>,
): { correctIds: string[]; wrongIds: string[] } {
  const correctIds: string[] = [];
  const wrongIds: string[] = [];
  if (after.config.mode !== 'practice') return { correctIds, wrongIds };
  for (const qid of after.questionOrder) {
    if (!after.checked[qid] || before.checked[qid]) continue;
    const q = questionsById.get(qid);
    if (!q || !isKeyed(q)) continue;
    const r = grade(q, after.answers[qid]);
    if (r === 'correct') correctIds.push(qid);
    else if (r === 'wrong') wrongIds.push(qid);
  }
  return { correctIds, wrongIds };
}

/**
 * Điểm do máy chủ chấm (ExamGrade) → Summary cho màn kết quả / xem lại. Công tắc tắt (`ok` vắng):
 * chỉ có điểm, `detail` false. Câu không còn trong quiz vẫn tính (server chấm theo phiên).
 */
export function summaryFromGrade(
  examGrade: ExamGrade,
  session: Pick<Session, 'questionOrder' | 'timedOut'>,
  quiz: Pick<QuizShape<QuestionBase>, 'sections'>,
): Summary {
  const detail = examGrade.reveal && examGrade.ok !== undefined;
  const results: Record<string, GradeResult> = {};
  const ids: Record<GradeResult, string[]> = { correct: [], wrong: [], blank: [] };
  if (detail && examGrade.ok) {
    for (const qid of session.questionOrder) {
      if (!Object.hasOwn(examGrade.ok, qid)) continue;
      const ok = examGrade.ok[qid];
      const r: GradeResult = ok === true ? 'correct' : ok === false ? 'wrong' : 'blank';
      results[qid] = r;
      ids[r].push(qid);
    }
  }
  const titles = new Map(quiz.sections.map((s) => [s.id, s]));
  const perSection: SectionSummary[] = detail
    ? (examGrade.perSection ?? [])
        .map((s) => ({
          sectionId: s.sectionId,
          title: titles.get(s.sectionId)?.title ?? '',
          total: s.total,
          correct: s.correct,
          wrong: s.wrong,
          blank: s.blank,
          rank: titles.get(s.sectionId)?.sort_order ?? Number.MAX_SAFE_INTEGER,
        }))
        .sort((a, b) => a.rank - b.rank)
        .map(({ rank: _rank, ...s }) => s)
        .filter((s) => s.total > 0)
    : [];
  return {
    total: examGrade.total,
    correct: examGrade.correct,
    wrong: examGrade.wrong,
    blank: examGrade.blank,
    scorePct: examGrade.scorePct,
    durationSec: Math.max(0, examGrade.durationS ?? 0),
    timedOut: session.timedOut,
    correctIds: ids.correct,
    wrongIds: ids.wrong,
    blankIds: ids.blank,
    results,
    perSection,
    detail,
    late: examGrade.late,
    timeUnverified: examGrade.timeUnverified,
    autoSubmitted: examGrade.autoSubmitted === true,
  };
}

/** Bỏ phần đúng / sai từng câu (bài thi khi công tắc tắt): chỉ còn điểm tổng. */
export function withoutDetail(summary: Summary): Summary {
  if (!summary.detail) return summary;
  return {
    ...summary,
    detail: false,
    correctIds: [],
    wrongIds: [],
    blankIds: [],
    results: {},
    perSection: [],
  };
}
