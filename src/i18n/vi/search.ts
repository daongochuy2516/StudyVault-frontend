// Chuỗi của tìm kiếm toàn site (P6-10, D-45): nút trên header, trang /search, trợ giúp.
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const search = {
  // Nút trên header (phím tắt /)
  'search.open': 'Tìm kiếm',
  'search.openShortcut': 'Tìm kiếm (phím /)',

  // Trang
  'search.title': 'Tìm kiếm',
  'search.input': 'Tìm trong nội dung',
  'search.placeholder': 'Tên không gian, bài học, câu hỏi…',
  'search.clear': 'Xoá chữ tìm',
  'search.typeLabel': 'Loại kết quả',
  'search.type.all': 'Tất cả',
  'search.type.space': 'Không gian',
  'search.type.lesson': 'Bài học',
  'search.type.quiz': 'Quiz',
  'search.type.question': 'Câu hỏi',
  'search.type.other': 'Khác',
  'search.inSpace': 'Chỉ trong: {space}',
  'search.inSpaceUnknown': 'Chỉ trong một không gian',
  'search.inSpaceClear': 'Bỏ lọc không gian',
  'search.onlyThisSpace': 'Chỉ tìm trong không gian này',

  // Trạng thái
  'search.hint.title': 'Gõ ít nhất 2 ký tự để tìm',
  'search.hint.body':
    'Tìm không dấu: “triet hoc” khớp “Triết học”. Đặt cụm từ trong ngoặc kép để tìm đúng cụm, thêm dấu trừ trước một từ để loại kết quả có từ đó.',
  'search.tooLong': 'Chữ tìm dài quá 200 ký tự, hãy rút gọn.',
  'search.empty.title': 'Không tìm thấy kết quả',
  'search.empty.body':
    'Thử từ khác, bỏ bớt từ, hoặc chọn “Tất cả”. Chỉ nội dung đã xuất bản mà bạn được xem mới hiện ở đây.',
  'search.empty.inSpace': 'Không có kết quả trong không gian này.',
  'search.total': 'Khoảng {count} kết quả',
  'search.totalOne': '1 kết quả',
  'search.loadMore': 'Xem thêm kết quả',
  'search.limitReached': 'Đã hiện tối đa số kết quả. Hãy thêm từ để thu hẹp.',
  'search.results': 'Kết quả tìm kiếm',

  // Nhóm
  'search.group.space': 'Không gian',
  'search.group.lesson': 'Bài học',
  'search.group.quiz': 'Quiz',
  'search.group.question': 'Câu hỏi',
  'search.group.other': 'Tài liệu và liên kết',
  'search.groupCount': '{label} ({count})',

  // Một kết quả
  'search.kind.space': 'Không gian',
  'search.kind.lesson': 'Bài học',
  'search.kind.quiz': 'Quiz',
  'search.kind.question': 'Câu hỏi',
  'search.kind.pdf': 'PDF',
  'search.kind.html': 'Trang HTML',
  'search.kind.link': 'Liên kết',
  'search.questionNumber': 'Câu {number}',
  'search.inHeading': 'Mục: {heading}',

  // Trợ giúp (/help#tim-kiem)
  'search.help.title': 'Tìm kiếm',
  'search.help.intro':
    'Nút kính lúp trên thanh trên cùng (hoặc phím /) mở trang tìm kiếm. Kết quả gồm không gian, bài học (kèm đoạn trích và mục chứa chữ tìm), quiz, từng câu hỏi và tài liệu khác.',
  'search.help.accents':
    'Tìm không dấu và không phân biệt hoa thường: “duong loi” khớp “Đường lối”. Từ cuối cùng khớp cả phần đầu từ, nên gõ dở vẫn ra kết quả.',
  'search.help.syntax':
    'Cụm từ trong ngoặc kép (“vật chất”) tìm đúng cụm; dấu trừ trước một từ (-ý thức) loại kết quả có từ đó; “or” giữa hai từ tìm từ này hoặc từ kia.',
  'search.help.scope':
    'Chỉ nội dung đã xuất bản mà bạn được xem mới hiện. Không gian không liệt kê trên trang chủ chỉ hiện khi bạn là thành viên, người biên tập, hoặc đã mở khoá bằng mật khẩu. Bản nháp và thùng rác không bao giờ hiện, kể cả với admin.',
  'search.help.questions':
    'Câu hỏi khớp theo đề và các phương án; bấm vào sẽ mở Kho đáp án của quiz ở đúng câu. Câu của quiz chỉ thi thử không hiện trong kết quả. Đáp án và lời giải thích không bao giờ được dùng để tìm.',
  'search.help.filters':
    'Lọc theo loại (Không gian, Bài học, Quiz, Câu hỏi, Khác) nằm trên địa chỉ trang, nên có thể chia sẻ link kết quả.',
  'search.help.open': 'Mở trang tìm kiếm',
} as const;
