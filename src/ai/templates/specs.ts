// Đặc tả định dạng dùng chung cho các mẫu prompt, để mọi mẫu nói cùng một thứ: SVQF cho mẫu quiz
// (08 §4.1), SVLF cho mẫu bài học (08 §4.5–4.6), SVAF cho bảng đáp án của đề PDF (08 §4.8), PDF cho mẫu
// tạo file PDF (08 §4.9).
// SVQF phải khớp parser ở src/formats/svqf.ts: tên trường, loại câu, giới hạn lấy thẳng từ SVQF_LIMITS;
// SVAF khớp src/formats/svaf.ts (SVAF_LIMITS).
// Luật công thức / dấu \ trong JSON / Mermaid / ảnh viết một lần ở các đoạn RULE_* bên dưới và ghép vào
// mọi đặc tả, để SVQF, SVAF, SVLF không lệch nhau (D-52).
import {
  ASSET_NAME_MAX,
  OPTION_LETTERS,
  SVLF_ALLOWED_HTML,
  SVLF_FORMAT,
  SVLF_LIMITS,
  SVLF_QUIZ_VERSION,
  SVLF_VERSION,
  SVAF_FORMAT,
  SVAF_LIMITS,
  SVAF_VERSION,
  SVQF_FORMAT,
  SVQF_LIMITS,
  SVQF_VERSION,
} from '../../formats';

const FENCE = '```';
const L = SVQF_LIMITS;
const FIRST_LETTER = OPTION_LETTERS[0];
const LAST_LETTER = OPTION_LETTERS[L.maxOptions - 1];

// ---- Đoạn luật dùng chung ----------------------------------------------------------------------

/** Dấu công thức: chỉ `$` / `$$`, chỉ lệnh toán KaTeX (ChatGPT, Gemini hay dùng `\( \)`, `\[ \]`). */
export const RULE_MATH_DELIMS = `- KHÔNG viết công thức bằng \\( \\) hay \\[ \\] (web chỉ đọc $ và $$). Chỉ dùng lệnh toán của KaTeX:
  không \\newcommand, \\usepackage, \\begin{tikzpicture}, \\includegraphics.`;

/** Dấu `\` của LaTeX trong chuỗi JSON (jsonRepair.ts sửa được phần lớn nhưng không phải mọi trường hợp). */
export const RULE_JSON_BACKSLASH = `- Trong chuỗi JSON mỗi dấu \\ viết thành \\\\: "$\\\\frac{1}{2}$", "$\\\\sqrt{3}$", "$a \\\\cdot b$". Viết một dấu \\ là sai
  ("\\f" thành ký tự điều khiển). Xuống dòng trong chuỗi viết \\n. Ký hiệu $ không phải công thức (tiền tệ…) viết \\\\$.`;

/** Hình trong câu hỏi: bảng / Mermaid khi vẽ lại được, còn lại là ảnh `asset:`; không bao giờ chép TikZ. */
export const RULE_MERMAID = `- Hình: bảng số liệu → bảng Markdown. Lưu đồ, sơ đồ khối, cây, sơ đồ quan hệ → khối ${FENCE}mermaid ngay trong
  chuỗi (các dòng nối bằng \\n, dùng "flowchart TD"; nhãn có ký tự đặc biệt đặt trong nháy kép, trong JSON viết \\").
  Hình khác (hình học, đồ thị hàm số, hình TikZ, mạch điện, bản đồ, ảnh chụp) → ảnh "asset:" như dòng dưới.
  KHÔNG chép mã TikZ, không bịa URL, không dùng ảnh ngoài.`;

/** Không để lại dấu trích dẫn của giao diện chat (W_AI_ARTIFACT). */
export const RULE_NO_CITATIONS =
  '- Không chèn dấu trích dẫn của giao diện chat (【…】, [cite: …], [1]).';

/**
 * Luật đặt tên và chèn ảnh `asset:`. `quiz`: ảnh ở đề, phương án, lời giải; `key`: bảng đáp án chỉ có
 * lời giải nên chỉ có ảnh lời giải.
 */
export function ruleImages(kind: 'quiz' | 'key'): string {
  const names =
    kind === 'quiz'
      ? `đặt đúng chỗ trong "stem", phương án hoặc "explanation".
  Tên: "<key>-c<n>.png" cho hình của câu (thêm "-2", "-3"… nếu nhiều hình), "<key>-c<n>-<a|b|…>.png" cho hình
  của một phương án, "<key>-c<n>-giai.png" cho hình chỉ có trong lời giải.`
      : `đặt đúng chỗ trong "explanation".
  Tên: "<key>-c<n>-giai.png" (thêm "-2", "-3"… nếu nhiều hình).`;
  return `- Ảnh: ![Hình: mô tả ngắn](asset:<tên>) ${names} <key> là "key" của phần, <n> là "n"
  của câu; tên chỉ gồm a-z, 0-9, ".", "-", "_", tối đa ${ASSET_NAME_MAX} ký tự. Tên và mô tả ảnh không được để lộ đáp án.`;
}

/** Danh sách ảnh sau khối kết quả (wizard đối chiếu với các tham chiếu `asset:`). */
export const IMAGE_LIST_TITLE = 'Ảnh cần tải lên:';
const ruleImageList = (block: string) =>
  `- Ngay sau khối ${block}, nếu có ảnh "asset:" thì ghi "${IMAGE_LIST_TITLE}" rồi mỗi ảnh một dòng
  "- <tên>: <hình nào, câu mấy, trang mấy>".`;

/**
 * Đặc tả đầy đủ, chèn vào cuối mỗi mẫu quiz. Còn hai chỗ trống: `{{language}}`, `{{batchSize}}`
 * (điền bằng `fillTemplate`).
 */
export const SPEC_SVQF = `ĐỊNH DẠNG ĐẦU RA: StudyVault Quiz Format (SVQF) v${SVQF_VERSION}, là JSON, đặt trong một khối ${FENCE}json.

{
  "format": "${SVQF_FORMAT}",
  "version": ${SVQF_VERSION},
  "title": "<tên bộ câu hỏi>",
  "language": "{{language}}",
  "sections": [
    {
      "key": "<mã phần, chữ thường không dấu, ví dụ p1>",
      "title": "<tên phần>",
      "description": "<mô tả phần>",
      "questions": [
        {
          "n": <số câu, số nguyên từ 1, không trùng trong phần>,
          "type": "single" | "multiple" | "true_false" | "short_text",
          "stem": "<đề bài, Markdown>",
          "options": ["<phương án 1>", "<phương án 2>", ...],
          "answer": "B" | ["A", "C"] | true | ["đáp án chấp nhận"],
          "explanation": "<giải thích ngắn, Markdown>",
          "lockOptions": true,
          "tags": ["..."],
          "difficulty": 1 | 2 | 3,
          "source": "<vị trí trong tài liệu, ví dụ: tr. 12>",
          "confidence": "low",
          "note": "<ghi chú cho người soạn>"
        }
      ]
    }
  ]
}

QUY TẮC:
- Bắt buộc: "format", "version", "sections"; mỗi phần có "title" và ít nhất một câu; mỗi câu có "stem" và "answer".
- "key" của phần: chỉ gồm a-z, 0-9, "-", "_", tối đa ${L.sectionKey} ký tự.
- "n": số nguyên từ 1, không trùng trong một phần.
- "type" mặc định là "single", có thể bỏ. "single": answer là MỘT chữ cái. "multiple": mảng chữ cái, không trùng.
  "true_false": không có options, answer là true/false. "short_text": không có options, answer là mảng đáp án chấp nhận.
- "single" và "multiple" có từ ${L.minOptions} đến ${L.maxOptions} phương án. Chữ cái ${OPTION_LETTERS.slice(0, 3).join(', ')}… ${LAST_LETTER} ứng với phương án thứ 1, 2, 3… ${L.maxOptions} trong "options".
- KHÔNG ghi tiền tố "${FIRST_LETTER}.", "B)", "a/" trong nội dung phương án.
- Giữ đúng dấu tiếng Việt (nếu nội dung là tiếng Việt). Code dùng ${FENCE}ngôn-ngữ.

CÔNG THỨC, ẢNH, SƠ ĐỒ:
- Công thức viết LaTeX trong $...$ (trong dòng) hoặc $$...$$ (công thức riêng).
${RULE_MATH_DELIMS}
${RULE_JSON_BACKSLASH}
${RULE_MERMAID}
${ruleImages('quiz')}
${RULE_NO_CITATIONS}

QUY TẮC KHÁC:
- Đặt "lockOptions": true nếu có phương án phụ thuộc vị trí như "Cả A và B", "Tất cả đều đúng",
  "Không có phương án nào đúng".
- "difficulty": 1 là dễ, 2 là vừa, 3 là khó.
- Chỉ ghi "confidence": "low" cho câu bạn KHÔNG chắc (đáp án phải đoán, chữ mờ hoặc mất chữ, đề có thể sai,
  đáp án ghi trong tài liệu có vẻ sai), kèm "note" giải thích. Câu chắc chắn thì bỏ trường này.
- Độ dài tối đa: "stem" ${L.stem} ký tự, mỗi phương án ${L.option}, "explanation" ${L.explanation}, "note" ${L.note},
  "source" ${L.source}; tối đa ${L.tags} thẻ, mỗi thẻ ${L.tag} ký tự. "title" của bộ câu hỏi ${L.quizTitle} ký tự,
  "title" của phần ${L.sectionTitle}, "description" của phần ${L.sectionDescription}.
  "short_text": tối đa ${L.shortTextAnswers} đáp án chấp nhận, mỗi đáp án ${L.shortTextAnswer} ký tự.
- Cả lần nhập (mọi lô cộng lại): tối đa ${L.sections} phần và ${L.questionsPerImport} câu.
- Bỏ các trường tuỳ chọn không có thông tin. Không thêm trường lạ.
- JSON phải hợp lệ: dùng nháy kép, escape dấu " bên trong chuỗi thành \\", không có dấu phẩy thừa.
- Nếu nội dung dài hơn {{batchSize}} câu: chia nhiều lô, mỗi lô tối đa {{batchSize}} câu. Mỗi lô là một khối
  ${FENCE}json đầy đủ (có "format", "version", "sections"), chép y nguyên "title" của bộ câu hỏi và "key",
  "title" của phần như ở lô đầu tiên (giống từng ký tự, không viết lại cho gọn), "n" của lô sau đánh tiếp lô trước. Hết một lô thì dừng và ghi: "Còn tiếp — trả lời 'tiếp' để lấy lô sau". Lô cuối ghi: "HẾT".
${ruleImageList(`${FENCE}json`)}
- Ngoài khối ${FENCE}json, danh sách ảnh và dòng trạng thái lô, không viết gì thêm.`;

/** Quy tắc rút gọn, dùng trong prompt sửa lỗi (08 §4.7). Không có chỗ trống. */
export const SPEC_SVQF_RULES_SHORT = `- Mỗi lô là một khối ${FENCE}json: {"format": "${SVQF_FORMAT}", "version": ${SVQF_VERSION}, "sections": [{"key", "title", "questions": [...]}]}.
- Mỗi câu có "n", "stem", "answer". "type" mặc định "single": "answer" là MỘT chữ cái. "multiple": mảng chữ cái, không trùng.
  "true_false": không có "options", "answer" là true/false. "short_text": không có "options", "answer" là mảng đáp án chấp nhận.
- "single" / "multiple" có ${L.minOptions}–${L.maxOptions} phương án; chữ cái ${FIRST_LETTER}–${LAST_LETTER} ứng với phương án thứ 1–${L.maxOptions}. Không ghi tiền tố "A.", "B)" trong phương án.
- "lockOptions": true khi có phương án kiểu "Cả A và B", "Tất cả đều đúng". "difficulty" là 1, 2 hoặc 3.
- Chỉ ghi "confidence": "low" (kèm "note") khi không chắc chắn. Không thêm trường lạ.
- Công thức chỉ trong $...$ / $$...$$ (không \\( \\), \\[ \\]); trong chuỗi JSON mỗi dấu \\ viết thành \\\\ ("$\\\\frac{1}{2}$").
- JSON hợp lệ: nháy kép, escape \\" trong chuỗi, không có dấu phẩy thừa. Ngoài khối ${FENCE}json, không viết gì thêm.`;

// ---- SVLF (bài học) -------------------------------------------------------------------------------
// Đặc tả dùng chung cho mẫu bài học (08 §4.5–4.6). Phải khớp parser ở src/formats/svlf.ts: front matter
// là tập con YAML (một cấp, không lồng), khoá ở SVLF_KEYS, giới hạn lấy từ SVLF_LIMITS, cảnh báo thân bài
// (W_H1, W_HEADING_SKIP, W_CODE_LANG, W_HTML, W_ASSET_NAME, W_QUIZ_*) được phòng trước bằng quy tắc.
// Câu hỏi nhúng `:::quiz` (SVLF v2, 07 §2.7) chỉ dạy dạng viết thẳng (AI không biết slug / số câu của
// quiz trong web), dạng tham chiếu chỉ khi người dùng đưa sẵn; mẫu chỉ thêm khối khi tuỳ chọn bật.

const FENCE4 = '````';
const LL = SVLF_LIMITS;
/** 500000 → "500.000" (cách viết số tiếng Việt). */
const viNumber = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ALLOWED_HTML = SVLF_ALLOWED_HTML.map((tag) => `<${tag}>`).join(', ');

/**
 * Ví dụ khối `:::quiz` viết thẳng trong SPEC_SVLF (test chạy parser trên nó). Có `\cdot` (trong chuỗi
 * JSON viết `\\cdot`) để AI thấy dấu \ của LaTeX phải viết thành \\.
 */
export const QUIZ_EMBED_EXAMPLE = `:::quiz
{
  "stem": "Số $45_{10}$ viết trong hệ nhị phân là số nào?",
  "options": ["$101011_2$", "$101101_2$", "$110101_2$"],
  "answer": "B",
  "explanation": "$45 = 1 \\\\cdot 2^5 + 1 \\\\cdot 2^3 + 1 \\\\cdot 2^2 + 1 \\\\cdot 2^0$, nên $45_{10} = 101101_2$."
}
:::`;

/** Dòng trạng thái lô, giống mẫu quiz (wizard và người dùng nhận ra cùng một câu). */
export const BATCH_MORE = "Còn tiếp — trả lời 'tiếp' để lấy lô sau";
export const BATCH_END = 'HẾT';

/**
 * Đặc tả SVLF đầy đủ, chèn vào cuối mỗi mẫu bài học. Còn một chỗ trống `{{batchRule}}`: câu nói khi nào
 * chia lô và cắt lô ở đâu (mỗi mẫu một kiểu: theo mục "## " hay theo câu của đề).
 */
export const SPEC_SVLF = `ĐỊNH DẠNG ĐẦU RA: StudyVault Lesson Format (SVLF) v${SVLF_VERSION}, là Markdown có front matter, đặt trong MỘT khối
markdown mở bằng dòng ${FENCE4}markdown (BỐN dấu \`) và đóng bằng dòng chỉ có ${FENCE4} (BỐN dấu \`), để các khối ${FENCE}
bên trong (code, mermaid) không làm đứt khối ngoài.

${FENCE4}markdown
---
format: ${SVLF_FORMAT}
version: ${SVLF_VERSION}
title: <tiêu đề bài học>
summary: <một câu mô tả bài học>
tags: [<thẻ 1>, <thẻ 2>]
---

## <mục chính thứ nhất>

<nội dung>

### <mục con>

<nội dung>
${FENCE4}

FRONT MATTER (giữa hai dòng "---"):
- Bắt buộc: "format: ${SVLF_FORMAT}", "version: ${SVLF_VERSION}", "title". Tuỳ chọn: "summary", "tags", "layout" (flow hoặc paged).
  Không thêm khoá nào khác.
- Mỗi khoá một dòng "khoá: giá trị", viết sát lề trái, không thụt đầu dòng, không có khoá con lồng bên trong.
- "title" tối đa ${LL.title} ký tự, "summary" tối đa ${LL.summary} ký tự, mỗi giá trị viết trên MỘT dòng, không cần nháy.
  Giá trị có ký tự "#", hoặc bắt đầu bằng một trong các ký tự [ { " ' | > thì đặt cả giá trị trong nháy kép "…"
  (bên trong nháy kép viết \\" cho dấu ", \\\\ cho dấu \\).
- "tags" viết dạng [thẻ 1, thẻ 2]: tối đa ${LL.tags} thẻ, mỗi thẻ tối đa ${LL.tag} ký tự; thẻ có dấu phẩy hoặc dấu "#"
  thì đặt trong nháy kép, ví dụ [lập trình, "C#"].

THÂN BÀI (sau dòng "---" thứ hai):
- Mục chính dùng "## ", mục con "### " (sâu hơn nữa thì "#### "). KHÔNG dùng "# " (tiêu đề đã ở front matter).
  Heading đầu tiên là "## "; không nhảy cấp (sau "## " là "### ", không nhảy thẳng xuống "#### ").
  Mỗi heading tối đa ${LL.tocText} ký tự; mục lục lấy từ heading "## " và "### ".
- Không dùng dòng "---" hay "===" làm đường kẻ ngang (Markdown đọc thành heading).
- Công thức LaTeX: $...$ trong dòng; công thức riêng dùng $$...$$ (cả công thức trên một dòng, hoặc $$ đứng riêng
  một dòng ở đầu và cuối).
- Dấu $ không phải công thức (giá tiền, biến shell…) thì viết \\$, ví dụ "giá 5\\$"; một dấu $ trơn sẽ mở công thức.
  Trong code và \`...\` thì giữ nguyên $.
${RULE_MATH_DELIMS}
${RULE_NO_CITATIONS}
- Code: ${FENCE}<ngôn ngữ> (c, cpp, python, java, sql, js…), luôn ghi tên ngôn ngữ; không có ngôn ngữ thì ghi ${FENCE}text.
- Lưu đồ, sơ đồ: khối ${FENCE}mermaid dùng "flowchart TD". Bắt đầu / kết thúc ([...]), nhập / xuất [/.../], xử lý [...],
  điều kiện {...}. Nhãn có ký tự ( ) [ ] { } < > " ; thì đặt nhãn trong nháy kép, ví dụ B["In S (S > 0)"].
- Bảng: bảng Markdown. Danh sách: "- " hoặc "1. ".
- Ghi chú nổi bật (callout): dòng đầu là "> [!NOTE]", "> [!TIP]", "> [!IMPORTANT]", "> [!WARNING]" hoặc
  "> [!CAUTION]", các dòng nội dung sau đó cũng bắt đầu bằng "> ".
- Nội dung muốn giấu (đáp án, lời giải): dòng <details>, dòng <summary>Xem đáp án</summary>, một dòng trống,
  nội dung Markdown, một dòng trống, dòng </details>.
- Ngắt trang (khi in, hoặc chế độ xem từng trang): một dòng "<!-- pagebreak -->".
- HTML chỉ được dùng ${ALLOWED_HTML}; thẻ khác bị lọc bỏ. Dấu < trong câu chữ thường thì để khoảng trắng
  sau nó (a < b) hoặc viết trong $...$ hay \`...\`.
- Ảnh: KHÔNG bịa URL, không dùng link ảnh ngoài. Hình trong tài liệu (sơ đồ, ảnh chụp, biểu đồ) không vẽ lại được
  bằng bảng hay Mermaid thì chèn đúng chỗ: ![Hình N: mô tả ngắn](asset:hinh-N.png). Tên sau "asset:" chỉ gồm chữ
  thường không dấu, số, "-", "_", "." (tối đa ${LL.assetName} ký tự), N đánh liên tục từ 1 trong cả bài (kể cả qua các lô),
  không trùng. Người soạn sẽ tải ảnh lên với đúng tên đó.
- Câu hỏi nhúng (người học chọn đáp án ngay trong bài, web chấm và hiện giải thích): CHỈ thêm khi nhiệm vụ ở trên
  hoặc người dùng yêu cầu. Mỗi câu là một khối riêng: dòng ":::quiz", MỘT câu hỏi dạng JSON object, rồi dòng ":::".
  Ví dụ:

${QUIZ_EMBED_EXAMPLE}

  Quy tắc của khối:
  - Dòng ":::quiz" và dòng ":::" viết sát lề trái, mỗi dòng đứng riêng; trước và sau khối có một dòng trống. Không đặt
    khối trong danh sách, callout, bảng hay khối code; trong khối chỉ có JSON (không heading, không chữ khác, không bọc
    trong ${FENCE}json).
  - Trường của câu: "type" ("single" là mặc định, có thể bỏ; "multiple"; "true_false"; "short_text"), "stem" (đề,
    Markdown), "options", "answer", "explanation" (giải thích ngắn, Markdown, nên có). Không thêm trường khác.
  - "single" / "multiple": "options" có ${L.minOptions}–${L.maxOptions} phương án, không ghi tiền tố "${FIRST_LETTER}.", "B)" trong phương án; chữ cái
    ${OPTION_LETTERS.slice(0, 3).join(', ')}… ứng với phương án thứ 1, 2, 3…; "single": "answer" là MỘT chữ cái, "multiple": mảng chữ cái không trùng.
    Phương án hiện đúng thứ tự đã viết (không bị trộn). "true_false": không có "options", "answer" là true hoặc false.
    "short_text": không có "options", "answer" là mảng mọi cách viết đúng được chấp nhận, ví dụ ["8", "tám"].
  - JSON chuẩn: nháy kép, không dấu phẩy thừa, không chú thích. Trong chuỗi JSON mỗi dấu \\ viết thành \\\\ (LaTeX:
    "$\\\\frac{1}{2}$", "$a \\\\cdot b$"), dấu " viết \\", dấu $ không phải công thức viết \\\\$.
  - Đề, phương án, đáp án, giải thích chỉ dựa trên nội dung bài. "stem" tối đa ${L.stem} ký tự, mỗi phương án ${L.option},
    "explanation" ${L.explanation}.
  - Câu của một quiz có sẵn trên web (CHỈ khi người dùng cho slug của quiz và số câu): một dòng
    :::quiz item="<slug quiz>" ref="<mã phần>/<số câu>, <mã phần>/<số câu>", ví dụ :::quiz item="trac-nghiem" ref="p1/12, p1/13".
  - Bài có khối :::quiz phải ghi "version: ${SVLF_QUIZ_VERSION}" trong front matter.
- Cả bài (mọi lô cộng lại) tối đa ${viNumber(LL.body)} ký tự.

CHIA LÔ VÀ TRẠNG THÁI:
- {{batchRule}}
- Mỗi lô là một khối ${FENCE4}markdown đầy đủ: mở đầu bằng front matter chép y nguyên như ở lô đầu tiên (giống từng
  ký tự, không viết lại "title"), rồi thân bài nối tiếp đúng chỗ lô trước dừng: không lặp lại, không tóm tắt lại
  phần đã gửi, không bỏ sót. Web nối thân bài các lô theo thứ tự thành một bài.
- Ngay sau khối ${FENCE4}markdown, nếu lô có ảnh "asset:" thì ghi "Ảnh cần tải lên:" rồi mỗi ảnh một dòng
  "- <tên>: <hình nào trong tài liệu, trang mấy>".
- Dòng cuối cùng là dòng trạng thái lô: còn lô sau thì ghi "${BATCH_MORE}"; lô cuối
  (hoặc bài chỉ có một lô) ghi "${BATCH_END}".
- Ngoài khối ${FENCE4}markdown, danh sách ảnh và dòng trạng thái lô, không viết gì thêm.`;

// ---- SVAF (bảng đáp án của đề thi PDF) -------------------------------------------------------------
// Khớp parser ở src/formats/svaf.ts (D-53, 07 §3). Web hiện nguyên file PDF làm đề nên AI chỉ chép đáp án.

const K = SVAF_LIMITS;

/**
 * Đặc tả SVAF đầy đủ, chèn vào cuối mẫu `pdf-exam-key`. Còn hai chỗ trống `{{language}}`, `{{batchSize}}`
 * (như SPEC_SVQF).
 */
export const SPEC_SVAF = `ĐỊNH DẠNG ĐẦU RA: StudyVault Answer-key Format (SVAF) v${SVAF_VERSION}, là JSON, đặt trong một khối ${FENCE}json.
CHỈ có bảng đáp án theo số câu: web hiện nguyên file PDF của đề và phiếu trả lời theo số câu, nên KHÔNG chép đề
hay nội dung phương án.

{
  "format": "${SVAF_FORMAT}",
  "version": ${SVAF_VERSION},
  "title": "<tên đề>",
  "language": "{{language}}",
  "examCode": "<mã đề, nếu đề có>",
  "pages": <tổng số trang của file PDF>,
  "answerPages": [<trang của file PDF chứa bảng đáp án hoặc lời giải>],
  "sections": [
    {
      "key": "<mã phần, chữ thường không dấu, ví dụ p1>",
      "title": "<tên phần như trên đề>",
      "description": "<mô tả phần>",
      "type": "single" | "multiple" | "true_false" | "short_text",
      "options": <số phương án mặc định của phần>,
      "count": <số câu của phần theo đề; mỗi ý a), b)… của câu đúng / sai tính là một câu>,
      "questions": [
        {
          "n": <số câu in trên đề>,
          "label": "<nhãn in trên đề nếu khác n, ví dụ 1a>",
          "type": "single" | "multiple" | "true_false" | "short_text",
          "options": <số phương án, chỉ ghi khi khác phần>,
          "answer": "B" | ["A", "C"] | true | ["đáp án chấp nhận"],
          "page": <trang của file PDF chứa câu>,
          "explanation": "<lời giải, Markdown>",
          "confidence": "low",
          "note": "<ghi chú cho người soạn>"
        }
      ]
    }
  ]
}

QUY TẮC:
- Bắt buộc: "format", "version", "sections"; mỗi phần có "title" và ít nhất một câu; mỗi câu có "n" và "answer".
- "n": số câu IN TRÊN ĐỀ, số nguyên từ 1, không trùng trong một phần. Đề chia phần mà số câu bắt đầu lại từ 1 thì
  mỗi phần là một "section" riêng ("key" lần lượt "p1", "p2"…, tối đa ${K.sectionKey} ký tự a-z, 0-9, "-", "_").
- Câu đúng / sai có các ý a), b), c), d): mỗi ý là một câu "true_false" riêng, "n" liên tiếp trong phần, "label"
  là "1a", "1b"… "label" tối đa ${K.label} ký tự (chữ, số, . ( ) / -), chỉ ghi khi khác "n".
- "count" bằng số câu phải có trong "questions" của phần: đề in 4 câu đúng / sai, mỗi câu 4 ý, thì "count" là 16.
- "type" và "options" của câu lấy theo phần; phần không ghi thì "single" và 4 phương án. Chỉ ghi ở câu khi khác
  phần. "options" là SỐ phương án (${K.minOptions}–${K.maxOptions}), không chép nội dung phương án.
- "single": "answer" là MỘT chữ cái in hoa (${OPTION_LETTERS.slice(0, 3).join(', ')}… ứng với phương án thứ 1, 2, 3…), kể cả khi đề in a, b, c.
  "multiple": mảng chữ cái, không trùng. "true_false": true hoặc false. "short_text": mảng mọi cách viết đúng được
  chấp nhận: số thập phân ghi cả "0,5" và "0.5"; phân số và số thập phân nếu cả hai đều đúng; không ghi đơn vị trừ
  khi đề yêu cầu.
- "page": số thứ tự trang trong FILE PDF (trang đầu tiên của file là 1), không phải số in ở chân trang. "pages":
  tổng số trang của file. "answerPages": các trang của file có bảng đáp án hoặc lời giải (người soạn sẽ bỏ các
  trang đó trước khi giao đề); không có thì bỏ trường này.
- File có nhiều mã đề: hỏi lại người dùng muốn mã đề nào trước khi làm; mỗi lần chỉ một mã đề ("examCode", tối đa
  ${K.examCode} ký tự).
- Chỉ ghi "confidence": "low" cho câu bạn KHÔNG chắc (đáp án phải tự giải mà không chắc, chữ mờ, bảng đáp án có vẻ
  sai), kèm "note" giải thích. Câu chắc chắn thì bỏ trường này.

CÔNG THỨC, ẢNH TRONG LỜI GIẢI:
- Công thức viết LaTeX trong $...$ (trong dòng) hoặc $$...$$ (công thức riêng).
${RULE_MATH_DELIMS}
${RULE_JSON_BACKSLASH}
${ruleImages('key')}
${RULE_NO_CITATIONS}

QUY TẮC KHÁC:
- Độ dài tối đa: "title" ${K.quizTitle} ký tự, "title" của phần ${K.sectionTitle}, "description" ${K.sectionDescription}, "explanation" ${K.explanation},
  "note" ${K.note}. "short_text": tối đa ${K.shortTextAnswers} đáp án chấp nhận, mỗi đáp án ${K.shortTextAnswer} ký tự.
- Cả lần nhập (mọi lô cộng lại): tối đa ${K.sections} phần và ${K.questionsPerImport} câu.
- Bỏ các trường tuỳ chọn không có thông tin. Không thêm trường lạ.
- JSON phải hợp lệ: dùng nháy kép, escape dấu " bên trong chuỗi thành \\", không có dấu phẩy thừa.
- Nếu đề dài hơn {{batchSize}} câu: chia nhiều lô, mỗi lô tối đa {{batchSize}} câu. Mỗi lô là một khối ${FENCE}json
  đầy đủ (có "format", "version", "sections"), chép y nguyên "title", "examCode" và "key", "title" của phần như ở
  lô đầu tiên. Hết một lô thì dừng và ghi: "${BATCH_MORE}". Lô cuối ghi: "${BATCH_END}".
${ruleImageList(`${FENCE}json`)}
- Ngoài khối ${FENCE}json, danh sách ảnh và dòng trạng thái lô, không viết gì thêm.`;

/** Quy tắc SVAF rút gọn, dùng trong prompt sửa lỗi (08 §4.7). Không có chỗ trống. */
export const SPEC_SVAF_RULES_SHORT = `- Mỗi lô là một khối ${FENCE}json: {"format": "${SVAF_FORMAT}", "version": ${SVAF_VERSION}, "sections": [{"key", "title", "questions": [...]}]}. Không chép đề hay phương án.
- Mỗi câu có "n" (số in trên đề) và "answer". "type" / "options" (SỐ phương án, ${K.minOptions}–${K.maxOptions}) lấy theo phần, mặc định "single" và 4.
  "single": MỘT chữ cái in hoa. "multiple": mảng chữ cái không trùng. "true_false": true/false. "short_text": mảng đáp án chấp nhận.
- "label" (≤ ${K.label} ký tự) chỉ khi nhãn trên đề khác "n", ví dụ "1a". "page" là số trang trong FILE PDF (trang đầu là 1).
- Chỉ ghi "confidence": "low" (kèm "note") khi không chắc chắn. Không thêm trường lạ.
- Công thức chỉ trong $...$ / $$...$$ (không \\( \\), \\[ \\]); trong chuỗi JSON mỗi dấu \\ viết thành \\\\ ("$\\\\frac{1}{2}$").
- JSON hợp lệ: nháy kép, escape \\" trong chuỗi, không có dấu phẩy thừa. Ngoài khối ${FENCE}json, không viết gì thêm.`;

// ---- PDF (AI tạo file PDF; web nhập thành mục PDF để đọc, không parse) ------------------------------

/** Câu AI trả lời khi không tạo được file (trang onboarding nhận ra và gợi ý mục bài học SVLF). */
export const PDF_FALLBACK_LINE = 'KHÔNG TẠO ĐƯỢC PDF';
/** Cỡ file tối đa (MB), như ITEM_FILE_LIMITS.pdf ở api/itemFiles.ts. */
export const PDF_MAX_MB = 50;

/** Đặc tả file PDF, chèn vào cuối mẫu `pdf-document`. Còn chỗ trống `{{examKeyText}}` (đề thi: thêm SVAF). */
export const SPEC_PDF = `ĐỊNH DẠNG ĐẦU RA: MỘT file PDF (web nhập file này thành mục PDF để đọc).
- Nếu bạn không tạo được file (không có công cụ tạo hay gửi file), trả lời đúng một dòng "${PDF_FALLBACK_LINE}" rồi
  dừng; không gửi LaTeX, HTML hay văn bản thay thế.
- Khổ A4 dọc, lề 2 cm, chữ 11–12 pt, có số trang; tài liệu dài hơn 10 trang thì có mục lục và bookmark.
- Chữ thật chọn được (không phải ảnh chụp trang). Dùng phông có đủ dấu tiếng Việt (Noto Sans, Noto Serif, DejaVu;
  LaTeX thì XeLaTeX hoặc LuaLaTeX với fontspec). Kiểm tra lại: không có ô vuông, không chữ mất dấu.
- Công thức dựng thành ký hiệu toán; hình TikZ, đồ thị vẽ thành hình, không để mã nguồn.
- File tối đa ${PDF_MAX_MB} MB. Tên file chữ thường không dấu, nối bằng "-", đuôi .pdf, ví dụ "on-tap-chuong-1.pdf".
- Không bịa nội dung ngoài yêu cầu; không chèn dấu trích dẫn của giao diện chat.
- Sau khi gửi file, ghi dòng "Đã tạo: <tên file> (<số trang> trang)".{{examKeyText}}
- Dòng cuối cùng ghi "${BATCH_END}".`;
