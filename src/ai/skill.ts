// Claude Skill cho trợ lý nhập liệu (P6-25, 08 §5.1, v3): thư mục `studyvault-import/` gồm SKILL.md, các
// mẫu prompt (đã áp bản admin sửa trong web), đặc tả SVQF / SVLF / SVAF / PDF và ví dụ đầu ra; đóng thành .zip để
// tải lên claude.ai (Settings → Capabilities → Skills). Nội dung gửi Claude, không qua t().
//
// Luật SKILL.md (tài liệu Agent Skills của Anthropic): front matter YAML có `name` (≤ 64 ký tự, chữ
// thường / số / gạch nối, không chứa "anthropic" / "claude") và `description` (≤ 1024 ký tự, không
// có thẻ XML); SKILL.md nằm ở gốc thư mục skill; file khác được SKILL.md nhắc tới để Claude đọc khi cần.
import { SVAF_VERSION, SVLF_VERSION, SVQF_VERSION } from '../formats';
import { projectKeySpec, projectLessonSpec, projectPdfSpec, projectSpec } from './instructions';
import { overridesById, withOverride, type PromptOverride } from './overrides';
import { ALL_TEMPLATES, BATCH_END, BATCH_MORE, PDF_FALLBACK_LINE } from './templates';
import { QUIZ_ON } from './templates/lessonConvert';
import type { PromptTemplate } from './templates/types';

export const SKILL_NAME = 'studyvault-import';
export const SKILL_ZIP_FILE = 'studyvault-import-skill.zip';
/** Tăng khi sửa nội dung SKILL.md ngoài phần lấy từ mẫu / đặc tả. */
export const SKILL_VERSION = 3;

export const SKILL_DESCRIPTION =
  'Chuyển tài liệu học (PDF, Word, slide, ảnh chụp) thành nội dung nhập vào web học tập StudyVault: ' +
  'bộ câu hỏi trắc nghiệm theo định dạng SVQF (JSON), bài học theo định dạng SVLF (Markdown có front matter), ' +
  'bảng đáp án cho đề PDF (SVAF, JSON) hoặc file PDF tài liệu / đề thi. ' +
  'Dùng khi người dùng muốn trích câu hỏi có sẵn, soạn câu hỏi mới, giải đề trắc nghiệm, chuyển tài liệu thành ' +
  'bài học, giải đề tự luận, lập bảng đáp án cho đề PDF, làm file PDF cho StudyVault, hoặc nhắc tới SVQF, SVLF, ' +
  'SVAF, StudyVault.';

/** Khi nào dùng mẫu nào (cột đầu bảng trong SKILL.md). */
const WHEN: Record<string, string> = {
  'quiz-extract': 'Tài liệu đã có câu hỏi trắc nghiệm: "trích quiz", "chép câu hỏi"',
  'quiz-generate': 'Tài liệu là bài giảng / giáo trình chưa có câu hỏi: "soạn N câu", "ra đề"',
  'quiz-solve': 'Có đề trắc nghiệm nhưng không có đáp án: "giải đề"',
  'lesson-convert':
    'Biến tài liệu thành bài học đọc trên điện thoại: "làm bài học" (thêm "có câu hỏi kiểm tra" nếu muốn câu trắc nghiệm :::quiz trong bài)',
  'lesson-solve-exam': 'Đề tự luận chưa có lời giải: "giải đề tự luận", "giải chi tiết đề"',
  'pdf-exam-key': 'Có file PDF của một đề thi, cần bảng đáp án theo số câu: "đề PDF → bảng đáp án"',
  'pdf-document':
    'Cần một file PDF (tài liệu đọc, hoặc đề thi kèm bảng đáp án): "làm file PDF", "làm đề PDF kèm đáp án"',
};

/**
 * Ghi chú thêm vào đầu file mẫu: prompt trong file ghi tuỳ chọn mặc định (vd. không thêm `:::quiz`),
 * nên yêu cầu ở bảng WHEN mà mặc định tắt phải nói rõ dòng nào đổi thành gì (không thì hai file mâu thuẫn).
 */
const TEMPLATE_NOTES: Record<string, string> = {
  'lesson-convert': `Người dùng muốn "có câu hỏi kiểm tra" / "câu trắc nghiệm trong bài" thì dòng "Câu hỏi nhúng" của prompt đổi thành: ${QUIZ_ON}`,
};

/** Đầu ra là khối ```json (SVQF, SVAF). */
const isJsonOutput = (template: PromptTemplate) =>
  template.output === 'svqf' || template.output === 'svaf';

/**
 * Phần trong khối ```json / ````markdown của ví dụ đầu ra (bỏ dòng trạng thái lô). Mẫu PDF: cả ví dụ
 * (dòng báo đã tạo file, bảng đáp án nếu là đề thi, dòng trạng thái).
 */
export function exampleBody(template: PromptTemplate): string {
  if (template.output === 'pdf') return template.example.trim() + '\n';
  const fence = isJsonOutput(template) ? '```json\n' : '````markdown\n';
  const close = isJsonOutput(template) ? '\n```' : '\n````';
  const start = template.example.indexOf(fence);
  if (start < 0) return template.example;
  const from = start + fence.length;
  const end = template.example.indexOf(close, from);
  return template.example.slice(from, end < 0 ? undefined : end).trim() + '\n';
}

/** Đuôi file ví dụ: json (SVQF, SVAF), md (SVLF, PDF). */
export function exampleExt(template: PromptTemplate): string {
  return isJsonOutput(template) ? 'json' : 'md';
}

function templateFile(template: PromptTemplate, overridden: boolean): string {
  const extra = TEMPLATE_NOTES[template.id];
  const note =
    (extra ? `\n> ${extra}` : '') +
    (overridden ? '\n> Bản này do admin sửa trong web StudyVault (ghi đè bản mặc định).' : '');
  return `# ${template.title} (${template.id} v${template.version})

> ${template.description}
> Người dùng cần đính kèm: ${template.attachHint}
> Prompt dưới đây ghi sẵn tuỳ chọn mặc định. Người dùng yêu cầu khác (số câu, ngôn ngữ, có giải thích, chủ đề…) thì làm theo yêu cầu, miễn vẫn đúng đặc tả.${note}

${template.render()}
`;
}

function skillMd(templates: readonly { t: PromptTemplate; overridden: boolean }[]): string {
  const versions = templates
    .map(({ t, overridden }) => `${t.id} v${t.version}${overridden ? ' (đã sửa trong web)' : ''}`)
    .join(', ');
  const rows = templates
    .map(
      ({ t }) =>
        `| ${WHEN[t.id] ?? t.description} | ${t.title} | \`templates/${t.id}.md\` | \`examples/${t.id}.${exampleExt(t)}\` |`,
    )
    .join('\n');
  return `---
name: ${SKILL_NAME}
description: ${JSON.stringify(SKILL_DESCRIPTION)}
---

# StudyVault · Trợ lý nhập liệu

> Tạo bởi web StudyVault (skill v${SKILL_VERSION}, mẫu: ${versions}, SVQF v${SVQF_VERSION}, SVLF v${SVLF_VERSION}, SVAF v${SVAF_VERSION}).

Người dùng đính kèm tài liệu học và yêu cầu bằng một câu ngắn. Bạn chuyển nội dung sang định dạng web
StudyVault đọc được: SVQF cho câu hỏi trắc nghiệm, SVLF cho bài học, SVAF cho bảng đáp án của đề thi PDF, hoặc
một file PDF. Người dùng dán câu trả lời của bạn vào web (file PDF thì tải lên), web tự kiểm tra rồi lưu.

## Chọn mẫu

| Khi người dùng muốn | Mẫu | Làm theo | Ví dụ đầu ra |
| --- | --- | --- | --- |
${rows}

## Cách làm

1. Xác định việc theo bảng trên. Không rõ (ví dụ không biết muốn trích hay soạn mới) thì hỏi lại MỘT câu ngắn.
2. Đọc file mẫu tương ứng trong \`templates/\` và làm đúng như mẫu.
3. Đặc tả đầy đủ: \`reference/svqf.md\` (câu hỏi), \`reference/svlf.md\` (bài học), \`reference/svaf.md\` (bảng
   đáp án của đề PDF), \`reference/pdf.md\` (file PDF). Ví dụ đầu ra trong \`examples/\`.
4. Câu hỏi: trả về một khối \`\`\`json. Bài học: một khối \`\`\`\`markdown. Bảng đáp án: một khối \`\`\`json SVAF,
   không chép đề. File PDF: gửi một file PDF; không tạo được file thì trả lời đúng "${PDF_FALLBACK_LINE}".
   Kết quả dài thì chia lô theo đặc tả; cuối mỗi câu trả lời ghi dòng trạng thái lô: "${BATCH_END}" hoặc "${BATCH_MORE}".
5. Người dùng gõ "tiếp": gửi lô kế tiếp. Người dùng dán danh sách lỗi do web tạo: chỉ gửi lại các câu được
   nêu, đã sửa, giữ nguyên "key" của phần và "n" của câu.

## Luật chung

- Đọc hết mọi trang và ảnh trước khi làm. Chỉ dùng nội dung trong tài liệu đính kèm. Không bịa câu hỏi, đáp án,
  nguồn hay URL ảnh. Không chèn dấu trích dẫn của giao diện chat (【…】, [cite: …]).
- Trả lời đúng định dạng, không thêm lời dẫn ngoài khối kết quả và dòng trạng thái lô.
- Câu không chắc chắn: đánh dấu đúng như đặc tả ("confidence": "low" + "note" với câu hỏi; ô
  "> [!WARNING]" với bài học) để người soạn duyệt lại.
`;
}

/**
 * Các file của skill: { đường dẫn trong zip: nội dung }. Đường dẫn bắt đầu bằng `studyvault-import/`.
 * `overrides`: bản admin sửa trong web (bản sai / mẫu lạ bị bỏ qua, như wizard).
 */
export function buildSkillFiles(overrides: readonly PromptOverride[] = []): Record<string, string> {
  const byId = overridesById(overrides);
  const templates = ALL_TEMPLATES.map((base) => {
    const t = withOverride(base, byId.get(base.id));
    return { t, overridden: t !== base };
  });
  const root = SKILL_NAME;
  const files: Record<string, string> = {
    [`${root}/SKILL.md`]: skillMd(templates),
    [`${root}/reference/svqf.md`]: `# StudyVault Quiz Format (SVQF) v${SVQF_VERSION}\n\n${projectSpec()}\n`,
    [`${root}/reference/svlf.md`]: `# StudyVault Lesson Format (SVLF) v${SVLF_VERSION}\n\n${projectLessonSpec()}\n`,
    [`${root}/reference/svaf.md`]: `# StudyVault Answer-key Format (SVAF) v${SVAF_VERSION}\n\n${projectKeySpec()}\n`,
    [`${root}/reference/pdf.md`]: `# File PDF\n\n${projectPdfSpec()}\n`,
  };
  for (const { t, overridden } of templates) {
    files[`${root}/templates/${t.id}.md`] = templateFile(t, overridden);
    files[`${root}/examples/${t.id}.${exampleExt(t)}`] = exampleBody(t);
  }
  return files;
}

/** Đóng gói thành .zip (fflate tải lười: chỉ cần khi bấm tải). */
export async function buildSkillZip(
  overrides: readonly PromptOverride[] = [],
): Promise<Uint8Array> {
  const { strToU8, zipSync } = await import('fflate');
  const files = buildSkillFiles(overrides);
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])),
    { level: 6 },
  );
}
