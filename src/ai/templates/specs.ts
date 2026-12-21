// Đặc tả định dạng dùng chung cho các mẫu prompt, để mọi mẫu nói cùng một thứ: SVQF cho mẫu quiz
// (08 §4.1), SVLF cho mẫu bài học (08 §4.5–4.6).
// SVQF phải khớp parser ở src/formats/svqf.ts: tên trường, loại câu, giới hạn lấy thẳng từ SVQF_LIMITS.
import {
  OPTION_LETTERS,
  SVLF_ALLOWED_HTML,
  SVLF_FORMAT,
  SVLF_LIMITS,
  SVLF_QUIZ_VERSION,
  SVLF_VERSION,
  SVQF_FORMAT,
  SVQF_LIMITS,
  SVQF_VERSION,
} from '../../formats';

const FENCE = '```';
const L = SVQF_LIMITS;
const FIRST_LETTER = OPTION_LETTERS[0];
const LAST_LETTER = OPTION_LETTERS[L.maxOptions - 1];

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
- Giữ đúng dấu tiếng Việt (nếu nội dung là tiếng Việt). Công thức viết LaTeX trong $...$; ký hiệu $ không phải công thức (tiền tệ…) viết \\\\$ trong chuỗi JSON;
  code dùng ${FENCE}ngôn-ngữ.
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
- Ngoài khối ${FENCE}json và dòng trạng thái lô, không viết gì thêm.`;

/** Quy tắc rút gọn, dùng trong prompt sửa lỗi (08 §4.7). Không có chỗ trống. */
export const SPEC_SVQF_RULES_SHORT = `- Mỗi lô là một khối ${FENCE}json: {"format": "${SVQF_FORMAT}", "version": ${SVQF_VERSION}, "sections": [{"key", "title", "questions": [...]}]}.
- Mỗi câu có "n", "stem", "answer". "type" mặc định "single": "answer" là MỘT chữ cái. "multiple": mảng chữ cái, không trùng.
  "true_false": không có "options", "answer" là true/false. "short_text": không có "options", "answer" là mảng đáp án chấp nhận.
- "single" / "multiple" có ${L.minOptions}–${L.maxOptions} phương án; chữ cái ${FIRST_LETTER}–${LAST_LETTER} ứng với phương án thứ 1–${L.maxOptions}. Không ghi tiền tố "A.", "B)" trong phương án.
- "lockOptions": true khi có phương án kiểu "Cả A và B", "Tất cả đều đúng". "difficulty" là 1, 2 hoặc 3.
- Chỉ ghi "confidence": "low" (kèm "note") khi không chắc chắn. Không thêm trường lạ.
- JSON hợp lệ: nháy kép, escape \\" trong chuỗi, không có dấu phẩy thừa. Ngoài khối ${FENCE}json, không viết gì thêm.`;

// ---- SVLF (bài học) -------------------------------------------------------------------------------
// Đặc tả dùng chung cho mẫu bài học (08 §4.5–4.6). Phải khớp parser ở src/formats/svlf.ts: front matter
// là tập con YAML (một cấp, không lồng), khoá ở SVLF_KEYS, giới hạn lấy từ SVLF_LIMITS, cảnh báo thân bài
// (W_H1, W_HEADING_SKIP, W_CODE_LANG, W_HTML, W_ASSET_NAME, W_QUIZ_*) được phòng trước bằng quy tắc.
// Câu hỏi nhúng `:::quiz` (SVLF v2, 07 §2.7) chỉ dạy dạng viết thẳng (Claude không biết slug / số câu của
// quiz trong web), dạng tham chiếu chỉ khi người dùng đưa sẵn; mẫu chỉ thêm khối khi tuỳ chọn bật.

const FENCE4 = '````';
const LL = SVLF_LIMITS;
/** 500000 → "500.000" (cách viết số tiếng Việt). */
const viNumber = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ALLOWED_HTML = SVLF_ALLOWED_HTML.map((tag) => `<${tag}>`).join(', ');

/**
 * Ví dụ khối `:::quiz` viết thẳng trong SPEC_SVLF (test chạy parser trên nó). Có `\cdot` (trong chuỗi
 * JSON viết `\\cdot`) để Claude thấy dấu \ của LaTeX phải viết thành \\.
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
