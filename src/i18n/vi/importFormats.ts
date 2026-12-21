// Chuỗi của định dạng nhập (batch E, FT): mã lỗi / cảnh báo mới của src/formats (W_LATEX_ESCAPE, W_MATH_DELIM,
// bảng đáp án SVAF…), tên trường SVAF, nút tải file hướng dẫn cho AI. Mã cũ vẫn ở quizAdmin.ts.
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const importFormats = {
  'importFormats.field.label': 'Nhãn',
  'importFormats.field.page': 'Trang',
  'importFormats.field.pages': 'Số trang',
  'importFormats.field.answerPages': 'Trang đáp án',
  'importFormats.field.examCode': 'Mã đề',
  'importFormats.field.count': 'Số câu trên đề',

  'importFormats.issue.E_FORMAT_ANSWER_KEY':
    'Đây là bảng đáp án cho đề PDF (SVAF), không phải bộ câu hỏi. Dùng trình nhập đề PDF.',
  'importFormats.issue.E_FORMAT_QUIZ':
    'Đây là bộ câu hỏi SVQF, không phải bảng đáp án. Dùng trình nhập quiz thường.',
  'importFormats.issue.E_FORMAT_SVAF':
    'Không phải bảng đáp án SVAF (cần format "studyvault.answerkey", version 1).',
  'importFormats.issue.E_EXAM_CODE_MISMATCH': 'Mã đề “{examCode}” khác lô trước (“{expected}”).',
  'importFormats.issue.W_ASSET_NAME':
    'Tên ảnh “{name}” không hợp lệ (chỉ a-z, 0-9, “.”, “-”, “_”, tối đa 120 ký tự).',
  'importFormats.issue.W_LATEX_ESCAPE':
    'Đã tự sửa {count} chỗ dấu \\ của LaTeX (đầu tiên: {seq}, dòng {line}). Kiểm tra công thức ở bước Xem trước.',
  'importFormats.issue.W_MATH_DELIM':
    'Công thức viết bằng \\( \\) hoặc \\[ \\]: web chỉ đọc $…$ và $$…$$ (sửa tự động được).',
  'importFormats.issue.W_AI_ARTIFACT':
    'Còn dấu trích dẫn của giao diện chat (【…】, [cite: …]); sửa tự động sẽ bỏ đi.',
  'importFormats.issue.W_NUMERIC_VARIANT':
    'Đáp án “{answer}” thiếu cách viết “{variant}” (chấm điểm coi là khác nhau).',
  'importFormats.issue.W_SHARED_EXPLANATION_ASSET':
    'Lời giải dùng ảnh dùng chung “{name}”: quiz chỉ thi nên người xem không gian vẫn mở được ảnh này trước khi nộp. Dùng ảnh riêng của mục.',
  'importFormats.issue.W_KEY_COUNT': 'Phần có {count} câu nhưng đề ghi {expected} câu.',
  'importFormats.issue.W_KEY_LABEL_DUP': 'Nhãn “{label}” trùng với câu thứ {question} của phần.',
  'importFormats.issue.W_KEY_PAGE_RANGE': 'Trang {page} vượt quá số trang của file PDF ({pages}).',
  'importFormats.issue.W_KEY_PAGES_MISMATCH':
    'Bảng đáp án ghi {pages} trang nhưng file PDF có {actual} trang.',
  'importFormats.issue.W_KEY_ANSWER_PAGES':
    'File PDF còn trang đáp án / lời giải ({pages}): bỏ các trang này trước khi giao đề.',

  'importFormats.warn.W_ASSET_NAME': 'Tên ảnh sai',
  'importFormats.warn.W_LATEX_ESCAPE': 'Đã sửa dấu \\ của LaTeX',
  'importFormats.warn.W_MATH_DELIM': 'Dấu công thức \\( \\)',
  'importFormats.warn.W_AI_ARTIFACT': 'Dấu trích dẫn của AI',
  'importFormats.warn.W_NUMERIC_VARIANT': 'Thiếu cách viết số',
  'importFormats.warn.W_SHARED_EXPLANATION_ASSET': 'Ảnh lời giải dùng chung',
  'importFormats.warn.W_KEY_COUNT': 'Số câu khác đề',
  'importFormats.warn.W_KEY_LABEL_DUP': 'Nhãn trùng',
  'importFormats.warn.W_KEY_PAGE_RANGE': 'Trang ngoài file',
  'importFormats.warn.W_KEY_ANSWER_PAGES': 'PDF còn trang đáp án',

  'importFormats.instructions.download': 'Tải file hướng dẫn cho AI',
} as const;
