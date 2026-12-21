// Phân tích các lô đã dán trong wizard "Nhập bằng AI": bóc JSON, kiểm SVQF, gộp lô, áp chỉnh sửa
// tại chỗ, thu cảnh báo, chia thành dòng của bảng kiểm tra (08 §2 bước 4–5). Hàm thuần.
//
// Gộp lô: phần được ghép như parseSvqf (cùng "key"; phần không ghi key thì cùng tiêu đề, key tự sinh
// từ tiêu đề trên mọi phần của mọi lô). Câu có "n" trùng với một câu của LÔ DÁN TRƯỚC trong cùng phần
// (kể cả câu lỗi) thì THAY câu đó tại chỗ và dòng lỗi cũ biến mất (dán kết quả prompt sửa lỗi), không
// thì nối vào cuối phần. Lô sau gửi lại cả một phần bị hỏng thì lỗi của phần đó cũng hết. Trong cùng
// một lần dán, câu trùng số được giữ cả hai (cảnh báo W_NUMBER_GAP, chặn bước Lưu vì import_quiz từ
// chối).
//
// Bảng đáp án SVAF (đề PDF, D-53): mỗi khối được đổi sang SVQF giả (svafToSvqf) rồi đi đúng đường trên,
// nên thay câu theo key + n và prompt sửa lỗi dùng lại nguyên vẹn; thêm cảnh báo riêng (W_KEY_*).
//
// Định danh câu (`qid`) để ghi chỉnh sửa: `${key}|${n}|${thứ tự trong các câu cùng n của phần}`,
// không đổi khi dán thêm lô khác phần / khác số. Câu lỗi (chưa qua được kiểm tra) dùng vị trí trong
// lô: `err|${lô}|${khối}|${phần}|${câu}`.
import {
  answerKeySectionCounts,
  collectKeyWarnings,
  collectWarnings,
  describeIssuePath,
  detectFormat,
  EMPTY_SVAF_META,
  extractJson,
  LANGUAGE_RE,
  latexRepairWarnings,
  mergeAnswerKeyMeta,
  mergeKeyErrors,
  normalizeSectionKey,
  parseSvqf,
  svafToSvqf,
  SVQF_LIMITS,
  uniqueSectionKey,
  type FormatIssue,
  type SvafMeta,
} from '../../../formats';
import { normalizeForSearch, slugify } from '../../../lib/text';
import type { ImportPayload, ImportQuestion } from '../../quiz/types';
import type { PastedBatch, QuestionOverride } from './draft';

const L = SVQF_LIMITS;

export type RowStatus = 'ok' | 'warning' | 'error';

/** Một câu hợp lệ (có trong dữ liệu sẽ lưu). */
export interface QuestionRow {
  kind: 'question';
  qid: string;
  /** Vị trí trong `payload` (từ 0). */
  si: number;
  qi: number;
  sectionKey: string;
  sectionTitle: string;
  question: ImportQuestion;
  /** Ghi chú `note` của AI (không lưu vào câu). */
  note: string | null;
  batchId: string;
  edited: boolean;
  status: 'ok' | 'warning';
  issues: FormatIssue[];
}

/** Câu / phần / khối JSON không qua được kiểm tra: không có trong dữ liệu sẽ lưu. */
export interface ErrorRow {
  kind: 'error';
  qid: string;
  /** 'question' sửa tại chỗ được; 'section' / 'block' phải dán lại hoặc dùng prompt sửa lỗi. */
  scope: 'question' | 'section' | 'block';
  batchId: string;
  /** Lô thứ mấy (từ 0) trong danh sách. */
  batchIndex: number;
  sectionKey: string | null;
  sectionTitle: string | null;
  n: number | null;
  /** Đề bài thô (nếu đọc được) để nhận ra câu. */
  stem: string | null;
  /** Câu thô để mở trình soạn (scope = question). */
  raw: unknown;
  issues: FormatIssue[];
  status: 'error';
}

export type CheckRow = QuestionRow | ErrorRow;

export interface BatchReport {
  id: string;
  index: number;
  chars: number;
  /** Số khối ```json tìm thấy. */
  blocks: number;
  /** Câu hợp lệ thêm mới / thay câu của lô trước. */
  added: number;
  replaced: number;
  /** Số lỗi (E_*) trong lô. */
  errors: number;
  /**
   * Phần trùng `key` với phần của lô trước nhưng tiêu đề khác hẳn: tách thành phần riêng (khoá
   * mới) thay vì thay câu của phần cũ. Claude hay đặt lại "p1" khi chỉ được nhờ chép một phần.
   */
  keyConflicts: { key: string; newKey: string; title: string; existingTitle: string }[];
}

export interface Analysis {
  batches: BatchReport[];
  /** Mọi khối JSON của mọi lô theo thứ tự; `batch` của lỗi E_* trỏ vào đây (khối hỏng = undefined). */
  blocks: unknown[];
  rows: QuestionRow[];
  errorRows: ErrorRow[];
  /** null khi chưa có câu hợp lệ nào. */
  payload: ImportPayload | null;
  errors: FormatIssue[];
  warnings: FormatIssue[];
  /** Cảnh báo của cả bộ (không thuộc câu nào), ví dụ W_ANSWER_SKEW. */
  globalWarnings: FormatIssue[];
  questionCount: number;
  title: string | null;
  /** Định dạng đã phân tích. */
  format: 'svqf' | 'svaf';
  /** Thông tin bảng đáp án đã gộp (chỉ có ý nghĩa với `format: 'svaf'`). */
  meta: SvafMeta;
}

export interface AnalyzeOptions {
  /** Đề các câu đã có trong quiz đích (W_DUP_STEM). */
  existingStems?: readonly string[];
  /** Tên ảnh quiz đích dùng được (+ ảnh đã chọn chờ tải); không truyền thì bỏ qua W_MISSING_ASSET. */
  assets?: Iterable<string>;
  /** 'svqf' (mặc định): bộ câu hỏi. 'svaf': bảng đáp án của đề PDF (trình nhập đề PDF). */
  format?: 'svqf' | 'svaf';
  /** Số trang của file PDF đã chọn (SVAF, W_KEY_PAGE_RANGE). */
  pdfPages?: number;
  /** Quiz đích là quiz kín và tên ảnh dùng chung của không gian (W_SHARED_EXPLANATION_ASSET). */
  secretQuiz?: boolean;
  sharedAssets?: Iterable<string>;
}

// ---- Tiện ích đọc dữ liệu thô --------------------------------------------------------------

const record = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const text = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : null;

const positiveInt = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 ? v : null;

/** Khoá ghi trong JSON (đã chuẩn hoá); '' = không ghi, khoá tự sinh từ tiêu đề lúc gộp (như parseSvqf). */
function explicitSectionKey(section: Record<string, unknown> | null): string {
  const key = text(section?.key);
  return key ? normalizeSectionKey(key) : '';
}

/** Khoá hiển thị tạm cho dòng lỗi trước khi gộp (phần hỏng không vào dữ liệu nên không có khoá thật). */
function displaySectionKey(section: Record<string, unknown> | null): string | null {
  const key = text(section?.key);
  if (key) return normalizeSectionKey(key) || key.slice(0, L.sectionKey);
  return slugify(text(section?.title) ?? '', L.sectionKey) || null;
}

// ---- Một khối JSON -----------------------------------------------------------------------

/** Câu hợp lệ. */
interface ValidEntry {
  kind: 'valid';
  question: ImportQuestion;
  note: string | null;
  edited: boolean;
}

/**
 * Chỗ của một câu lỗi (dòng lỗi `qid`) trong phần: lô dán sau có câu hợp lệ cùng key + n thì thay
 * vào đúng chỗ này và dòng lỗi biến mất (dán kết quả prompt sửa lỗi, 08 §4.7).
 */
interface PendingEntry {
  kind: 'pending';
  qid: string;
  number: number | null;
}

type Entry = ValidEntry | PendingEntry;

const entryNumber = (e: Entry): number | null =>
  e.kind === 'valid' ? e.question.number : e.number;

interface BlockSection {
  /** Khoá ghi trong JSON; '' = tự sinh lúc gộp. */
  explicitKey: string;
  title: string;
  description: string | null;
  entries: Entry[];
  /** Dòng lỗi của các câu trong phần: điền khoá thật sau khi gộp. */
  errorRows: ErrorRow[];
}

/** Phần hỏng cả phần: lô sau gửi lại phần cùng khoá (hoặc cùng tiêu đề khi không ghi khoá) thì hết lỗi. */
interface SectionError {
  row: ErrorRow;
  explicitKey: string;
  titleKey: string;
}

interface BlockContext {
  batch: PastedBatch;
  batchIndex: number;
  /** Khối thứ mấy trong lô (từ 0). */
  chunk: number;
  /** Chỉ số toàn cục trong `blocks`. */
  global: number;
  overrides: ReadonlyMap<string, QuestionOverride>;
  errorRows: ErrorRow[];
  sectionErrors: SectionError[];
  format: 'svqf' | 'svaf';
  /** Thông tin bảng đáp án của từng khối (theo chỉ số toàn cục). */
  metas: (SvafMeta | null)[];
}

function blockRow(ctx: BlockContext, qid: string, issues: FormatIssue[]): ErrorRow {
  return {
    kind: 'error',
    qid,
    scope: 'block',
    batchId: ctx.batch.id,
    batchIndex: ctx.batchIndex,
    sectionKey: null,
    sectionTitle: null,
    n: null,
    stem: null,
    raw: null,
    issues,
    status: 'error',
  };
}

/** Vị trí phần / câu (từ 0) mà lỗi trỏ vào; null = lỗi của cả khối. */
function errorPosition(issue: FormatIssue): { si: number | null; qi: number | null } {
  const loc = describeIssuePath(issue.path);
  return {
    si: loc.section === null ? null : loc.section - 1,
    qi: loc.question === null ? null : loc.question - 1,
  };
}

/**
 * Kiểm một khối; câu lỗi tách thành dòng lỗi (giữ chỗ trong phần), câu còn lại vẫn dùng được. Lỗi ở
 * gốc khối làm hỏng cả khối, lỗi của phần (thiếu tiêu đề…) làm hỏng cả phần. Khoá phần chưa đặt ở đây
 * mà đặt lúc gộp, trên mọi phần của mọi lô (như parseSvqf).
 */
function processBlock(input: unknown, ctx: BlockContext): BlockSection[] {
  let raw = input;
  let errors: FormatIssue[];
  if (ctx.format === 'svaf') {
    // Bảng đáp án: kiểm SVAF rồi dùng tài liệu SVQF giả (cùng chỉ số phần / câu) cho mọi bước sau.
    const conv = svafToSvqf(input, ctx.global);
    ctx.metas[ctx.global] = conv.meta;
    const svqfErrors = conv.doc ? parseSvqf(conv.doc).errors : [];
    errors = mergeKeyErrors(
      conv.errors,
      svqfErrors.map((e) => ({ ...e, batch: ctx.global })),
    );
    if (!conv.doc) {
      ctx.errorRows.push(blockRow(ctx, `blk|${ctx.batch.id}|${ctx.chunk}`, errors));
      return [];
    }
    raw = conv.doc;
  } else if (detectFormat(input) === 'svaf') {
    // Dán nhầm bảng đáp án vào trình nhập quiz.
    ctx.errorRows.push(
      blockRow(ctx, `blk|${ctx.batch.id}|${ctx.chunk}`, [
        { code: 'E_FORMAT', path: 'format', batch: ctx.global, params: { reason: 'answer_key' } },
      ]),
    );
    return [];
  } else {
    errors = parseSvqf(input).errors.map((e) => ({ ...e, batch: ctx.global }));
  }
  const rootErrors = errors.filter((e) => errorPosition(e).si === null);
  if (rootErrors.length > 0) {
    ctx.errorRows.push(blockRow(ctx, `blk|${ctx.batch.id}|${ctx.chunk}`, rootErrors));
    return [];
  }

  const rawRoot = record(raw) ?? {};
  const rawSections = Array.isArray(rawRoot.sections) ? rawRoot.sections : [];
  const out: BlockSection[] = [];

  rawSections.forEach((rawSectionValue: unknown, si) => {
    const rawSection = record(rawSectionValue);
    const mine = errors.filter((e) => errorPosition(e).si === si);
    const sectionErrors = mine.filter((e) => errorPosition(e).qi === null);
    const explicitKey = explicitSectionKey(rawSection);
    const shownKey = displaySectionKey(rawSection);
    const sectionTitle = text(rawSection?.title);
    const failSection = () => {
      const row: ErrorRow = {
        ...blockRow(ctx, `sec|${ctx.batch.id}|${ctx.chunk}|${si}`, mine),
        scope: 'section',
        sectionKey: shownKey,
        sectionTitle,
      };
      ctx.errorRows.push(row);
      ctx.sectionErrors.push({
        row,
        explicitKey,
        titleKey: normalizeForSearch(sectionTitle ?? ''),
      });
    };
    if (sectionErrors.length > 0 || !rawSection) {
      failSection();
      return;
    }

    const rawQuestions = Array.isArray(rawSection.questions) ? rawSection.questions : [];
    const byQuestion = new Map<number, FormatIssue[]>();
    for (const e of mine) {
      const { qi } = errorPosition(e);
      if (qi === null) continue;
      byQuestion.set(qi, [...(byQuestion.get(qi) ?? []), e]);
    }

    // Câu hợp lệ: kiểm lại riêng phần này chỉ với các câu không lỗi để lấy ImportQuestion theo thứ tự.
    const validIdx = rawQuestions.map((_, qi) => qi).filter((qi) => !byQuestion.has(qi));
    const parsed = new Map<number, ValidEntry>();
    const section: BlockSection = {
      explicitKey,
      title: sectionTitle ?? '',
      description: text(rawSection.description),
      entries: [],
      errorRows: [],
    };
    if (validIdx.length > 0) {
      const res = parseSvqf({
        ...rawRoot,
        sections: [{ ...rawSection, questions: validIdx.map((qi) => rawQuestions[qi]) }],
      });
      const s = res.data?.sections[0];
      if (!s || res.errors.length > 0) {
        failSection();
        return;
      }
      const notes = new Map(res.notes.map((n) => [n.path, n.text]));
      s.questions.forEach((q, j) => {
        const qi = validIdx[j];
        if (qi === undefined) return;
        const note = notes.get(`sections[0].questions[${j}].note`) ?? null;
        // parseSvqf gắn cờ 'duplicate' theo khối; tính lại trên dữ liệu đã gộp.
        parsed.set(qi, {
          kind: 'valid',
          question: { ...q, flags: q.flags.filter((f) => f !== 'duplicate') },
          note,
          edited: false,
        });
      });
      section.title = s.title;
      section.description = s.description;
    }

    rawQuestions.forEach((rq: unknown, qi) => {
      const ok = parsed.get(qi);
      if (ok) {
        section.entries.push(ok);
        return;
      }
      const qid = `err|${ctx.batch.id}|${ctx.chunk}|${si}|${qi}`;
      const override = ctx.overrides.get(qid);
      if (override) {
        if (override.question) {
          section.entries.push({
            kind: 'valid',
            question: override.question,
            note: null,
            edited: true,
          });
        }
        return;
      }
      const q = record(rq);
      const n = positiveInt(q?.n);
      const row: ErrorRow = {
        kind: 'error',
        qid,
        scope: 'question',
        batchId: ctx.batch.id,
        batchIndex: ctx.batchIndex,
        sectionKey: shownKey,
        sectionTitle: section.title || null,
        n,
        stem: text(q?.stem),
        raw: rq,
        issues: byQuestion.get(qi) ?? [],
        status: 'error',
      };
      ctx.errorRows.push(row);
      section.errorRows.push(row);
      section.entries.push({ kind: 'pending', qid, number: n });
    });
    if (section.entries.length > 0) out.push(section);
  });
  return out;
}

// ---- Gộp và phân tích ---------------------------------------------------------------------

type AccEntry = Entry & {
  batchId: string;
  batchSeq: number;
};

interface AccSection {
  key: string;
  title: string;
  description: string | null;
  entries: AccEntry[];
  /** Lô đã góp câu vào phần này. */
  batchIds: Set<string>;
}

function titleTokens(title: string): Set<string> {
  return new Set(
    normalizeForSearch(title)
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
}

/**
 * Hai tiêu đề có phải cùng một phần không. Claude hay viết lại tiêu đề giữa các lô ("PHẦN 1 – Bài tập
 * hỏi đáp Phần 1" rồi "Phần 1") nên không so khớp tuyệt đối: cùng phần khi tập từ của tiêu đề này nằm
 * trong tiêu đề kia, hoặc trùng ít nhất một nửa. "Phần 1" và "Phần 2", "S200" và "Phần 1" là khác.
 */
export function similarTitles(a: string, b: string): boolean {
  const x = titleTokens(a);
  const y = titleTokens(b);
  if (x.size === 0 || y.size === 0) return true;
  let common = 0;
  for (const w of x) if (y.has(w)) common++;
  if (common === x.size || common === y.size) return true;
  return common / (x.size + y.size - common) >= 0.5;
}

const WARNING_PATH_RE = /^sections\[(\d+)\]\.questions\[(\d+)\]/;

export function analyzeBatches(
  batches: readonly PastedBatch[],
  overrideList: readonly QuestionOverride[],
  options: AnalyzeOptions = {},
): Analysis {
  const overrides = new Map(overrideList.map((o) => [o.qid, o]));
  const format = options.format ?? 'svqf';
  const metas: (SvafMeta | null)[] = [];
  const repairWarnings: FormatIssue[] = [];
  const blocks: unknown[] = [];
  const allErrorRows: ErrorRow[] = [];
  const sectionErrors: SectionError[] = [];
  const reports: BatchReport[] = [];
  const sections: AccSection[] = [];
  const byKey = new Map<string, AccSection>();
  const byTitle = new Map<string, AccSection>();
  /** Phần có khoá tự sinh (lô chưa ghi khoá); lô sau ghi khoá cùng tiêu đề thì nhận khoá đó. */
  const autoKeyed = new Set<AccSection>();
  /** Dòng lỗi đã được lô dán sau thay (câu / phần cùng khoá). */
  const resolved = new Set<string>();
  /** Dòng lỗi câu → phần đã gộp, để điền khoá thật (khoá tự sinh có thể đổi khi lô sau ghi khoá). */
  const keyedRows: { row: ErrorRow; target: AccSection }[] = [];
  let title: string | null = null;

  /** Phần đích của một phần trong khối: như parseSvqf (khoá, rồi tiêu đề khi không ghi khoá). */
  const sectionFor = (s: BlockSection, batch: PastedBatch, report: BatchReport): AccSection => {
    const titleKey = normalizeForSearch(s.title);
    let target = s.explicitKey ? byKey.get(s.explicitKey) : byTitle.get(titleKey);
    // Cùng khoá nhưng là phần khác (tiêu đề không liên quan) của LÔ TRƯỚC: không gộp.
    if (
      target &&
      s.explicitKey &&
      !target.batchIds.has(batch.id) &&
      !similarTitles(target.title, s.title)
    ) {
      const conflictWith = target;
      target = byTitle.get(titleKey);
      if (!target) {
        const key = uniqueSectionKey(s.title, byKey, sections.length);
        target = {
          key,
          title: s.title,
          description: s.description,
          entries: [],
          batchIds: new Set(),
        };
        sections.push(target);
        byKey.set(key, target);
        byTitle.set(titleKey, target);
      }
      report.keyConflicts.push({
        key: s.explicitKey,
        newKey: target.key,
        title: s.title,
        existingTitle: conflictWith.title,
      });
      target.batchIds.add(batch.id);
      return target;
    }
    if (!target && s.explicitKey) {
      const sameTitle = byTitle.get(titleKey);
      if (sameTitle && autoKeyed.has(sameTitle)) {
        byKey.delete(sameTitle.key);
        sameTitle.key = s.explicitKey;
        byKey.set(s.explicitKey, sameTitle);
        autoKeyed.delete(sameTitle);
        target = sameTitle;
      }
    }
    if (!target) {
      const key = s.explicitKey || uniqueSectionKey(s.title, byKey, sections.length);
      target = {
        key,
        title: s.title,
        description: s.description,
        entries: [],
        batchIds: new Set(),
      };
      sections.push(target);
      byKey.set(key, target);
      if (!s.explicitKey) autoKeyed.add(target);
      if (!byTitle.has(titleKey)) byTitle.set(titleKey, target);
    } else if (!target.description && s.description) {
      target.description = s.description;
    }
    target.batchIds.add(batch.id);
    return target;
  };

  batches.forEach((batch, batchIndex) => {
    const report: BatchReport = {
      id: batch.id,
      index: batchIndex,
      chars: batch.text.length,
      blocks: 0,
      added: 0,
      replaced: 0,
      errors: 0,
      keyConflicts: [],
    };
    reports.push(report);
    const ex = extractJson(batch.text);
    const noJson = ex.errors.find((e) => e.batch === null);
    const ctxBase = {
      batch,
      batchIndex,
      overrides,
      errorRows: allErrorRows,
      sectionErrors,
      format,
      metas,
    };
    if (noJson) {
      allErrorRows.push(
        blockRow({ ...ctxBase, chunk: 0, global: blocks.length }, `blk|${batch.id}|0`, [noJson]),
      );
      return;
    }
    const failed = new Map(ex.errors.map((e) => [e.batch, e]));
    const chunkCount = ex.batches.length + ex.errors.length;
    report.blocks = chunkCount;
    // Dấu \ của LaTeX đã tự sửa: cảnh báo theo khối (chỉ số toàn cục).
    repairWarnings.push(
      ...latexRepairWarnings(ex.repairs.map((r) => ({ ...r, batch: blocks.length + r.batch }))),
    );
    let next = 0;
    for (let chunk = 0; chunk < chunkCount; chunk++) {
      const ctx: BlockContext = { ...ctxBase, chunk, global: blocks.length };
      const bad = failed.get(chunk);
      if (bad) {
        blocks.push(undefined);
        allErrorRows.push(
          blockRow(ctx, `blk|${batch.id}|${chunk}`, [{ ...bad, batch: ctx.global }]),
        );
        continue;
      }
      const raw = ex.batches[next++];
      blocks.push(raw);
      title ??= text(record(raw)?.title);
      for (const s of processBlock(raw, ctx)) {
        const target = sectionFor(s, batch, report);
        for (const row of s.errorRows) keyedRows.push({ row, target });
        // Lô trước hỏng cả phần này, lô này gửi lại phần đó: hết lỗi.
        if (s.entries.some((e) => e.kind === 'valid')) {
          const titleKey = normalizeForSearch(s.title);
          for (const se of sectionErrors) {
            if (se.row.batchId === batch.id) continue;
            if (se.explicitKey ? se.explicitKey === target.key : se.titleKey === titleKey) {
              resolved.add(se.row.qid);
            }
          }
        }
        for (const e of s.entries) {
          const entry: AccEntry = { ...e, batchId: batch.id, batchSeq: batch.seq };
          const n = entryNumber(e);
          // Câu cùng số của LÔ TRƯỚC (câu hợp lệ hoặc chỗ của câu lỗi).
          const matches: number[] = [];
          if (n !== null) {
            target.entries.forEach((x, i) => {
              if (x.batchId !== batch.id && entryNumber(x) === n) matches.push(i);
            });
          }
          const pendingMatches = matches.filter((i) => target.entries[i]?.kind === 'pending');
          // Câu lỗi chỉ thay chỗ của câu lỗi cũ (lần sửa vẫn hỏng); câu hợp lệ cũ giữ nguyên.
          const replaceAt = e.kind === 'pending' ? pendingMatches[0] : matches[0];
          if (replaceAt === undefined) {
            target.entries.push(entry);
            if (e.kind === 'valid') report.added++;
            continue;
          }
          const drop = new Set(pendingMatches.filter((i) => i !== replaceAt));
          for (const i of [replaceAt, ...drop]) {
            const old = target.entries[i];
            if (old?.kind === 'pending') resolved.add(old.qid);
          }
          target.entries[replaceAt] = entry;
          if (drop.size > 0) target.entries = target.entries.filter((_, i) => !drop.has(i));
          if (e.kind === 'valid') report.replaced++;
        }
      }
    }
  });

  for (const { row, target } of keyedRows) row.sectionKey = target.key;
  const errorRows = allErrorRows.filter((r) => !resolved.has(r.qid));
  const errorsByBatch = new Map<string, number>();
  for (const r of errorRows) {
    errorsByBatch.set(r.batchId, (errorsByBatch.get(r.batchId) ?? 0) + r.issues.length);
  }
  for (const report of reports) report.errors = errorsByBatch.get(report.id) ?? 0;

  // Định danh + chỉnh sửa tại chỗ. qid tính trên số GỐC (trước khi sửa) để ổn định.
  const finalSections: {
    key: string;
    title: string;
    description: string | null;
    rows: Omit<QuestionRow, 'si' | 'qi' | 'status' | 'issues'>[];
  }[] = [];
  for (const s of sections) {
    const seen = new Map<string, number>();
    const rows: Omit<QuestionRow, 'si' | 'qi' | 'status' | 'issues'>[] = [];
    for (const e of s.entries) {
      if (e.kind === 'pending') continue;
      const nk = e.question.number === null ? '-' : String(e.question.number);
      const occ = seen.get(nk) ?? 0;
      seen.set(nk, occ + 1);
      const qid = `${s.key}|${nk}|${occ}`;
      const override = overrides.get(qid);
      let question = e.question;
      let edited = e.edited;
      if (override && override.seq > e.batchSeq) {
        if (!override.question) continue;
        question = override.question;
        edited = true;
      }
      rows.push({
        kind: 'question',
        qid,
        sectionKey: s.key,
        sectionTitle: s.title,
        question: { ...question, flags: question.flags.filter((f) => f !== 'duplicate') },
        note: e.note,
        batchId: e.batchId,
        edited,
      });
    }
    if (rows.length > 0) {
      finalSections.push({ key: s.key, title: s.title, description: s.description, rows });
    }
  }

  const questionCount = finalSections.reduce((n, s) => n + s.rows.length, 0);
  const globalErrors: FormatIssue[] = [];
  if (questionCount > L.questionsPerImport) {
    globalErrors.push({
      code: 'E_LIMIT',
      path: '',
      batch: null,
      params: { count: questionCount, max: L.questionsPerImport },
    });
  }
  if (finalSections.length > L.sections) {
    globalErrors.push({
      code: 'E_LIMIT',
      path: 'sections',
      batch: null,
      params: { count: finalSections.length, max: L.sections },
    });
  }

  const payload: ImportPayload | null =
    questionCount === 0
      ? null
      : {
          title,
          language: languageOf(blocks),
          sections: finalSections.map((s) => ({
            key: s.key,
            title: s.title,
            description: s.description,
            questions: s.rows.map((r) => r.question),
          })),
        };

  // Mã đề khác nhau giữa các khối của bảng đáp án: lỗi chặn Lưu.
  const metaErrors: FormatIssue[] = [];
  const meta = format === 'svaf' ? mergeAnswerKeyMeta(metas, metaErrors) : EMPTY_SVAF_META;
  globalErrors.push(...metaErrors);

  const warnings = payload
    ? [
        ...repairWarnings,
        ...collectWarnings(payload, {
          existingStems: options.existingStems,
          assets: options.assets,
          ...(options.secretQuiz && options.sharedAssets
            ? { secretQuiz: true, sharedAssets: options.sharedAssets }
            : {}),
          answerKey: format === 'svaf',
        }),
        ...(format === 'svaf'
          ? collectKeyWarnings(
              payload,
              meta,
              answerKeySectionCounts(blocks, payload),
              options.pdfPages !== undefined ? { pdfPages: options.pdfPages } : {},
            )
          : []),
      ]
    : [];
  const issuesAt = new Map<string, FormatIssue[]>();
  const globalWarnings: FormatIssue[] = [];
  for (const w of warnings) {
    const m = WARNING_PATH_RE.exec(w.path);
    if (!m) {
      globalWarnings.push(w);
      continue;
    }
    const k = `${m[1]}|${m[2]}`;
    issuesAt.set(k, [...(issuesAt.get(k) ?? []), w]);
    // Câu trùng đề: gắn cờ 'duplicate' để admin duyệt sau khi lưu (như parseSvqf).
    if (w.code === 'W_DUP_STEM' && payload) {
      const q = payload.sections[Number(m[1])]?.questions[Number(m[2])];
      if (q && !q.flags.includes('duplicate')) q.flags.push('duplicate');
    }
  }

  const rows: QuestionRow[] = [];
  finalSections.forEach((s, si) =>
    s.rows.forEach((r, qi) => {
      const issues = issuesAt.get(`${si}|${qi}`) ?? [];
      const question = payload?.sections[si]?.questions[qi] ?? r.question;
      rows.push({ ...r, question, si, qi, issues, status: issues.length > 0 ? 'warning' : 'ok' });
    }),
  );

  if (globalErrors.length > 0) {
    errorRows.push({
      kind: 'error',
      qid: 'limit',
      scope: 'block',
      batchId: '',
      batchIndex: -1,
      sectionKey: null,
      sectionTitle: null,
      n: null,
      stem: null,
      raw: null,
      issues: globalErrors,
      status: 'error',
    });
  }

  return {
    batches: reports,
    blocks,
    rows,
    errorRows,
    payload,
    errors: errorRows.flatMap((r) => r.issues),
    warnings,
    globalWarnings,
    questionCount,
    title,
    format,
    meta,
  };
}

/** "language" của khối đầu tiên có ghi; mặc định 'vi' như parseSvqf. */
function languageOf(blocks: readonly unknown[]): string {
  for (const b of blocks) {
    const lang = text(record(b)?.language)?.toLowerCase();
    if (lang && lang.length <= L.language && LANGUAGE_RE.test(lang)) return lang;
  }
  return 'vi';
}

/**
 * Cảnh báo sửa được bằng "Sửa tự động" (autoFixPayload): W_PREFIX, W_LOCK_SUGGEST, số câu trùng,
 * W_MATH_DELIM, W_AI_ARTIFACT, W_NUMERIC_VARIANT.
 *
 * Bảng đáp án (`format: 'svaf'`): số câu trùng KHÔNG sửa tự động. Bỏ số của câu sau thì import_quiz
 * đánh số tiếp, phiếu trả lời có hai dòng "Câu 2" và câu in trên đề không còn khớp đáp án; số câu
 * là thứ duy nhất nối đáp án với đề, nên phải để người soạn (hoặc AI qua prompt sửa lỗi) sửa.
 */
export function isAutoFixable(issue: FormatIssue, format: 'svqf' | 'svaf' = 'svqf'): boolean {
  return (
    issue.code === 'W_PREFIX' ||
    issue.code === 'W_LOCK_SUGGEST' ||
    issue.code === 'W_MATH_DELIM' ||
    issue.code === 'W_AI_ARTIFACT' ||
    issue.code === 'W_NUMERIC_VARIANT' ||
    (format === 'svqf' && issue.code === 'W_NUMBER_GAP' && issue.params?.reason === 'duplicate')
  );
}

/**
 * Cảnh báo chỉ để báo, không gửi vào prompt sửa lỗi: W_LATEX_ESCAPE (dấu \ của LaTeX đã được sửa
 * trước khi parse), W_KEY_ANSWER_PAGES (người soạn bỏ trang đáp án khỏi file PDF; AI không sửa được,
 * và không được mời AI bỏ "answerPages").
 */
export function isInformational(issue: FormatIssue): boolean {
  return issue.code === 'W_LATEX_ESCAPE' || issue.code === 'W_KEY_ANSWER_PAGES';
}
