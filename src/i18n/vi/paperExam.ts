// Chuỗi của đề thi PDF phía người học (batch E, D-53): PDF cạnh phiếu trả lời, ô tròn theo số câu.
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const paperExam = {
  'paperExam.title': 'Đề thi PDF',
  // Màn bắt đầu
  'paperExam.setup.meta': '{n} câu · đề PDF {pages} trang',
  'paperExam.setup.metaNoPages': '{n} câu · đề PDF',
  'paperExam.setup.howTo':
    'Đọc đề trong file PDF rồi tô đáp án vào phiếu trả lời. Thứ tự câu và phương án giữ đúng như trên đề.',
  'paperExam.setup.examTitle': 'Thi trên đề',
  'paperExam.setup.practiceTitle': 'Luyện tập trên đề',
  'paperExam.setup.practiceDesc': 'Tô xong là biết đúng / sai, có giải thích nếu người soạn viết.',
  'paperExam.setup.startExam': 'Bắt đầu thi',
  'paperExam.setup.startPractice': 'Bắt đầu luyện tập',
  'paperExam.setup.noQuestions': 'Đề chưa có phiếu trả lời',
  'paperExam.setup.noQuestionsBody':
    'Người soạn chưa dán bảng đáp án nên chưa làm bài được. Bạn vẫn đọc được đề bên dưới.',
  // Bố cục: đề | phiếu
  'paperExam.pane.label': 'Hiển thị',
  'paperExam.pane.paper': 'Đề',
  'paperExam.pane.sheet': 'Phiếu trả lời ({answered}/{total})',
  'paperExam.pdf.noAccess': 'Không mở được file đề',
  'paperExam.pdf.noAccessBody': 'File đề không còn hoặc bạn không có quyền xem. Thử tải lại trang.',
  // Phiếu trả lời
  'paperExam.sheet.title': 'Phiếu trả lời',
  'paperExam.sheet.question': 'Câu {label}',
  // Nhãn ngắn hiện ở đầu dòng phiếu (bản dịch nên ngắn, cột hẹp); trình đọc màn hình đọc sheet.question.
  'paperExam.sheet.rowLabel': 'Câu {label}',
  'paperExam.sheet.multiple': 'Câu {label} (chọn nhiều)',
  'paperExam.sheet.page': 'tr. {page}',
  'paperExam.sheet.goPage': 'Câu {label}: mở trang {page} của đề',
  'paperExam.sheet.true': 'Đ',
  'paperExam.sheet.false': 'S',
  'paperExam.sheet.trueLabel': 'Đúng',
  'paperExam.sheet.falseLabel': 'Sai',
  'paperExam.sheet.textLabel': 'Câu {label}: câu trả lời',
  'paperExam.sheet.textPlaceholder': 'Nhập câu trả lời',
  'paperExam.sheet.correct': 'Đúng',
  'paperExam.sheet.correctOption': 'đáp án đúng',
  'paperExam.sheet.wrong': 'Sai',
  'paperExam.sheet.blank': 'Bỏ trống',
  'paperExam.sheet.answer': 'Đáp án: {answer}',
  'paperExam.sheet.explanation': 'Giải thích',
  'paperExam.sheet.keyboardHint':
    'Phím mũi tên chuyển giữa các ô của một câu, Space hoặc Enter để tô, Delete để xoá.',
  // Thanh dưới khi làm bài
  'paperExam.bar.answered': 'Đã tô {answered}/{total}',
  // Xem lại
  'paperExam.review.title': 'Xem lại phiếu trả lời',
  'paperExam.review.back': 'Kết quả',
} as const;
