// Chuỗi của câu hỏi nhúng trong bài học `:::quiz` (P6-16, D-46): cảnh báo SVLF, khung câu hỏi trong
// trình đọc (câu tham chiếu chấm trên máy chủ, D-51), mục trợ giúp. Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const embeds = {
  // Cảnh báo SVLF (trình soạn bài học, wizard nhập bài học)
  'embeds.issue.W_QUIZ_V1':
    'Khối :::quiz cần “version: {version}” trong front matter (tài liệu đang ghi version 1). Trình đọc vẫn hiện câu hỏi.',
  'embeds.issue.syntax.syntax':
    'Dòng :::quiz sai cú pháp: dùng item="slug-quiz" ref="p1/12, p1/13", hoặc để trống rồi viết một câu hỏi JSON và đóng bằng dòng :::.',
  'embeds.issue.syntax.item':
    'Thiếu hoặc sai item="…": cần slug của một quiz trong cùng không gian (chữ thường, số, dấu gạch ngang).',
  'embeds.issue.syntax.ref':
    'Thiếu hoặc sai ref="…": cần danh sách khoá phần/số câu, cách nhau bằng dấu phẩy, vd. ref="p1/12, p1/13".',
  'embeds.issue.syntax.unterminated':
    'Khối :::quiz chưa đóng: thêm một dòng chỉ có ::: ngay sau câu JSON. Người học không thấy câu này cho tới khi sửa.',
  'embeds.issue.syntax.empty': 'Khối :::quiz rỗng: viết một câu hỏi JSON giữa :::quiz và :::.',
  'embeds.issue.syntax.too_large': 'Câu hỏi trong khối :::quiz quá dài.',
  'embeds.issue.syntaxDetail': '{message} Chỗ sai: “{detail}”.',
  'embeds.issue.W_QUIZ_REFS':
    'Một khối :::quiz tham chiếu tối đa {max} câu; tách thành nhiều khối.',
  'embeds.issue.W_QUIZ_JSON':
    'Câu hỏi trong khối :::quiz không phải JSON hợp lệ (thiếu dấu phẩy, dấu nháy hay dấu ngoặc?).',
  'embeds.issue.W_QUIZ_QUESTION': 'Câu hỏi :::quiz: {message}',
  'embeds.issue.W_QUIZ_QUESTION_FIELD': 'Câu hỏi :::quiz, {field}: {message}',
  'embeds.issue.W_QUIZ_ESCAPE':
    'Câu hỏi :::quiz có “{seq}” với một dấu \\: trong chuỗi JSON, \\f, \\t, \\b, \\r, \\n là ký tự điều khiển nên công thức hiện sai. Viết hai dấu: “{fixed}”.',
  'embeds.issue.W_QUIZ_PREFIX':
    'Phương án của câu :::quiz còn tiền tố “A.”, “B)”: bỏ đi, web tự ghi chữ cái (để nguyên thì chữ cái hiện hai lần).',

  // Khung câu hỏi trong bài
  'embeds.label': 'Câu hỏi kiểm tra',
  'embeds.labelRef': 'Câu {n} · {section}',
  'embeds.multipleHint': 'Chọn tất cả đáp án đúng rồi bấm Kiểm tra.',
  'embeds.check': 'Kiểm tra',
  'embeds.retry': 'Làm lại',
  'embeds.reload': 'Thử lại',
  'embeds.correct': 'Chính xác!',
  'embeds.wrong': 'Chưa đúng.',
  'embeds.shortTextLabel': 'Câu trả lời của bạn',
  'embeds.acceptedAnswers': 'Đáp án chấp nhận: {answers}',
  'embeds.explanation': 'Giải thích',
  'embeds.loading': 'Đang tải câu hỏi…',
  'embeds.loadError': 'Không tải được câu hỏi trong bài.',
  'embeds.previewRef': 'Câu hỏi từ quiz “{item}”: {refs}',
  'embeds.checking': 'Đang chấm…',
  'embeds.check.offline':
    'Cần kết nối mạng để chấm câu này (câu lấy từ quiz được chấm trên máy chủ). Có mạng lại thì bấm Thử lại.',
  'embeds.check.failed': 'Không chấm được câu này. {message}',
  'embeds.uncheckableUpfront': 'Câu này hiện không chấm được nên chưa trả lời được.',
  'embeds.uncheckable':
    'Câu này hiện không chấm được: quiz có thể vừa chuyển sang chỉ cho thi hoặc bạn không còn xem được quiz. Tải lại trang để cập nhật.',
  'embeds.previewRefBody':
    'Xem trước không tải câu hỏi từ quiz. Mở bài ở trang đọc để thấy và thử trả lời.',

  // Khối hỏng (chỉ người soạn thấy)
  'embeds.problem.title': 'Khối :::quiz không hiển thị được',
  'embeds.problem.hint': 'Chỉ người soạn thấy khung này; người học không thấy gì ở chỗ này.',
  'embeds.problem.missing':
    'Không tìm thấy câu {ref} trong quiz “{item}”. Quiz phải cùng không gian và không nằm trong thùng rác; người học chỉ thấy câu của quiz đã xuất bản.',

  // Câu của quiz chỉ cho thi (chỉ người soạn thấy câu và khung nhắc này)
  'embeds.learnerHidden.title': 'Người học không thấy câu này',
  'embeds.learnerHidden':
    'Câu {ref} thuộc quiz “{item}” chỉ cho thi (tắt luyện tập) nên người học không thấy câu này trong bài; chỉ người soạn thấy. Bật luyện tập cho quiz, hoặc viết câu thẳng trong bài.',

  // Trợ giúp (/help#cau-hoi-trong-bai)
  'embeds.help.title': 'Câu hỏi trong bài học',
  'embeds.help.intro':
    'Bài học có thể chèn câu hỏi trắc nghiệm ngay giữa bài để người đọc tự kiểm tra, không cần đăng nhập. Câu viết thẳng trong bài chấm ngay trên máy; câu lấy từ quiz chấm trên máy chủ nên cần mạng.',
  'embeds.help.ref':
    'Lấy câu từ một quiz trong cùng không gian: một dòng :::quiz item="slug-quiz" ref="p1/12, p1/13" (khoá phần/số câu, tối đa 50 câu một khối).',
  'embeds.help.inline':
    'Viết câu hỏi thẳng trong bài: dòng :::quiz, rồi một câu hỏi dạng JSON giống một câu trong file quiz (stem, options, answer, explanation…), rồi dòng :::. Nhập bằng AI với mẫu “Chuyển tài liệu thành bài học” và bật “Câu hỏi kiểm tra cuối mỗi mục” thì Claude viết sẵn các khối này.',
  'embeds.help.answer':
    'Đáp án và giải thích chỉ hiện sau khi bấm trả lời; “Làm lại” để thử lần nữa. Câu lấy từ quiz: máy chủ chỉ gửi đáp án sau khi bạn trả lời. Câu viết thẳng trong bài: đáp án nằm trong nội dung bài, ai xem được bài là đọc được.',
  'embeds.help.noAttempts':
    'Trả lời câu hỏi trong bài không lưu lượt làm, không tính vào tiến độ hay ôn tập ngắt quãng. Muốn được ghi lại thì làm ở trang quiz.',
  'embeds.help.hidden':
    'Quiz nháp, quiz trong thùng rác, quiz ở không gian khác hoặc quiz chỉ cho thi (tắt luyện tập) thì người học không thấy câu đó; người soạn thấy một khung báo lỗi để sửa.',
  'embeds.help.version':
    'Bài dùng :::quiz cần “version: 2” trong front matter. Bản web cũ (trước khi có tính năng này) hiện khối :::quiz thành chữ thường, kể cả đáp án của câu viết thẳng.',
} as const;
