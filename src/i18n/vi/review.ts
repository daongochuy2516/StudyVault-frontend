// Chuỗi của ôn tập ngắt quãng (P6-12, 013_srs): thẻ "Ôn tập đến hạn" ở màn Thiết lập quiz, dòng
// "Lần ôn tới" ở màn kết quả, thẻ "Hôm nay cần ôn" ở /me, mục /help#on-tap-ngat-quang.
export const review = {
  'review.setup.title': 'Ôn tập đến hạn',
  'review.setup.body':
    '{n} câu đến hạn ôn theo lịch ôn ngắt quãng. Ôn đúng hạn thì lần sau sẽ cách xa hơn.',
  'review.setup.start': 'Ôn tập đến hạn ({n})',
  'review.setup.capped': 'Mỗi lượt ôn tối đa {max} câu, quá hạn lâu nhất trước.',
  'review.setup.empty': 'Hôm nay không còn câu nào cần ôn ở quiz này.',
  'review.setup.loading': 'Đang tải câu đến hạn…',
  'review.setup.failed': 'Không tải được câu đến hạn ôn.',
  'review.setup.retry': 'Thử lại',
  'review.setup.howItWorks': 'Cách ôn tập ngắt quãng hoạt động',

  'review.nextLabel': 'Lần ôn tới:',
  'review.result.dueNow': 'Còn {n} câu đến hạn ôn',

  'review.me.title': 'Hôm nay cần ôn',
  'review.me.body': 'Các câu đến hạn theo lịch ôn ngắt quãng, quá hạn lâu nhất trước.',
  'review.me.count': '{n} câu',
  'review.me.open': 'Ôn ngay',
  'review.me.openLabel': 'Ôn tập đến hạn: {title}',
  'review.me.empty': 'Hôm nay không có câu nào đến hạn ôn.',
  'review.me.failed': 'Không tải được danh sách cần ôn.',
  'review.me.retry': 'Thử lại',
  'review.me.total': 'Tổng {n} câu ở {quizzes} quiz',
  'review.me.partial': '(hiện {shown} quiz quá hạn lâu nhất)',

  'help.review.title': 'Ôn tập ngắt quãng',
  'help.review.intro':
    'Khi đã đăng nhập, mỗi câu bạn trả lời được xếp lịch ôn lại. Câu sai sẽ quay lại sớm, câu đúng thì lần sau cách xa dần, để ôn đúng lúc sắp quên.',
  'help.review.wrong':
    'Trả lời sai: ôn lại sau khoảng 10 phút, lịch của câu đó bắt đầu lại từ đầu.',
  'help.review.right':
    'Trả lời đúng khi đã tới hạn: lần sau cách 1 ngày, rồi 6 ngày, rồi xa dần (khoảng × hệ số dễ, ví dụ 15, 38 ngày…). Câu hay sai có hệ số dễ thấp hơn nên quay lại dày hơn.',
  'help.review.early':
    'Trả lời đúng khi chưa tới hạn không làm lịch xa thêm: cứ ôn thoải mái, lịch chỉ tiến khi bạn nhớ được sau đúng khoảng chờ.',
  'help.review.where':
    'Trang Tiến độ (/me) có thẻ “Hôm nay cần ôn” liệt kê quiz còn câu đến hạn. Ở màn thiết lập của quiz, nút “Ôn tập đến hạn” mở một lượt chỉ gồm các câu đó (tối đa 200 câu một lượt). Màn kết quả cho biết lần ôn tới.',
  'help.review.guest':
    'Khách (chưa đăng nhập) không có lịch ôn; câu sai vẫn được lưu trên trình duyệt như trước. Câu sai đưa từ trình duyệt lên tài khoản được tính là một lần sai nếu câu đó chưa từng sai trên tài khoản (câu đã từng sai giữ nguyên lịch ôn).',
  'help.review.reset':
    '“Xoá danh sách câu sai” không đổi lịch ôn; “Xoá tiến độ” của một quiz thì xoá luôn lịch ôn của quiz đó. Bỏ trống một câu không tính là một lần ôn.',
  'help.review.shortText':
    'Câu điền đáp án ngắn được chấm không phân biệt hoa thường, không dấu, bỏ khoảng trắng thừa, nên “ha noi” khớp với “Hà Nội”.',
} as const;
