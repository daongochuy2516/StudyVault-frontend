// Chuỗi của ảnh và Mermaid trong quiz (batch E, D-52): chèn ảnh trong trình soạn, ảnh thiếu, bước tải
// ảnh của trình nhập quiz. FC thêm khoá vào đây.
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const quizMedia = {
  // ---- Trình soạn câu: nút "Chèn ảnh" ----
  'quizMedia.insert.button': 'Chèn ảnh',
  'quizMedia.insert.buttonFor': 'Chèn ảnh vào {field}',
  'quizMedia.insert.title': 'Chèn ảnh',
  'quizMedia.insert.description':
    'Ảnh tải lên được thu nhỏ (cạnh dài tối đa 2000 px), chuyển sang WebP và thuộc riêng quiz này.',
  'quizMedia.insert.upload': 'Tải ảnh từ máy',
  'quizMedia.insert.existing': 'Ảnh có sẵn',
  'quizMedia.insert.none': 'Chưa có ảnh nào quiz này dùng được.',
  'quizMedia.insert.loading': 'Đang tải danh sách ảnh…',
  'quizMedia.insert.shared': 'Dùng chung',
  'quizMedia.insert.own': 'Riêng quiz',
  'quizMedia.insert.pick': 'Chèn “{name}”',
  'quizMedia.insert.uploaded': 'Đã tải lên và chèn ảnh “{name}”.',
  'quizMedia.insert.reused': 'Ảnh này đã có, chèn lại “{name}”.',
  'quizMedia.insert.inserted': 'Đã chèn ảnh “{name}”.',
  'quizMedia.insert.failed': 'Không chèn được ảnh “{name}”: {reason}',
  'quizMedia.insert.unnamed': 'ảnh',
  'quizMedia.insert.secretHint':
    'Quiz chỉ thi thử: ảnh dùng chung của không gian ai vào được không gian cũng xem được, kể cả trước khi nộp bài. Lời giải chỉ nên chèn ảnh riêng của quiz (ảnh tải lên ở đây luôn là ảnh riêng).',
  // ---- Trình soạn câu: cảnh báo ảnh dùng chung trong lời giải (W_SHARED_EXPLANATION_ASSET) ----
  'quizMedia.editor.sharedExplanation':
    'Quiz chỉ thi thử nhưng lời giải gọi ảnh dùng chung của không gian: {list}. Ảnh dùng chung xem được cả trước khi nộp bài; nếu ảnh lộ đáp án, xoá dòng ảnh đó và bấm "Chèn ảnh" để tải lên thành ảnh riêng của quiz.',
  // ---- Trình nhập quiz: ảnh còn thiếu (chọn trước, tải lên khi lưu) ----
  'quizMedia.wizard.title': 'Ảnh trong quiz',
  'quizMedia.wizard.noTarget':
    'Chọn quiz đích (hoặc không gian của quiz mới) để biết ảnh nào đã có.',
  'quizMedia.wizard.allPresent': 'Đủ cả {count} ảnh quiz gọi tới.',
  'quizMedia.wizard.missing':
    'Còn thiếu {count} ảnh. Chọn tệp cho từng tên dưới đây (AI liệt kê ở mục "Ảnh cần tải lên"); ảnh được tải lên khi bấm Lưu, sau khi quiz đích đã có.',
  'quizMedia.wizard.pick': 'Chọn ảnh',
  'quizMedia.wizard.replace': 'Đổi ảnh',
  'quizMedia.wizard.remove': 'Bỏ ảnh “{name}”',
  'quizMedia.wizard.pending': 'Tải lên khi lưu',
  'quizMedia.wizard.badName': 'Tên không hợp lệ, sửa trong JSON',
  'quizMedia.wizard.takenByOther': 'Tên này là ảnh riêng của mục khác, đổi tên trong JSON',
  'quizMedia.wizard.memoryOnly':
    'Ảnh đã chọn chỉ nằm trong tab này: tải lại trang thì phải chọn lại.',
  'quizMedia.wizard.optional':
    'Có thể lưu khi còn thiếu ảnh: chỗ thiếu sẽ không có ảnh. Muốn bổ sung sau, mở câu đó trong trình soạn quiz, bấm "Chèn ảnh" để thêm ảnh mới rồi xoá dòng ảnh cũ.',
  // ---- Trình nhập quiz: bước Lưu ----
  'quizMedia.save.pending': '{count} ảnh đã chọn sẽ được tải lên trước khi nhập câu hỏi.',
  'quizMedia.save.uploading': 'Đang tải ảnh lên ({done}/{total})…',
  'quizMedia.save.uploadFailed':
    'Không tải được ảnh “{name}”: {reason}. Câu hỏi chưa được nhập; bấm Lưu để thử lại.',
  'quizMedia.save.nameTaken':
    'Tên ảnh “{name}” đã là ảnh riêng của mục khác trong không gian. Câu hỏi chưa được nhập; đổi tên ảnh trong JSON rồi dán lại, hoặc bỏ tệp đã chọn ở bước Kiểm tra.',
} as const;
