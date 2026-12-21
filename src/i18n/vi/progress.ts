// Chuỗi của phần tiến độ học (Phase 5): đồng bộ lượt làm, câu sai, đánh dấu lên tài khoản,
// trang /me, gộp dữ liệu khách, tiến độ trên trang không gian, thống kê cho admin.
export const progress = {
  'progress.sync.saving': 'Đang lưu vào tài khoản…',
  'progress.sync.saved': 'Đã lưu vào tài khoản',
  'progress.sync.error': 'Chưa lưu được, sẽ thử lại khi có mạng',
  'progress.sync.rejected':
    'Không lưu được lượt này vào tài khoản (lượt quá lớn hoặc không còn quyền xem quiz)',
  'progress.summaryFailed': 'Không tải được câu sai và đánh dấu đã lưu trên tài khoản.',
  'progress.summaryRetry': 'Thử lại',
  'progress.flag.failed': 'Không lưu được đánh dấu',

  // P5-05 Gộp dữ liệu khách khi đăng nhập
  'progress.merge.title': 'Đưa câu sai lên tài khoản?',
  'progress.merge.body':
    'Trình duyệt này đang lưu {n} câu sai từ lúc bạn làm bài khi chưa đăng nhập. Đưa lên tài khoản để xem lại trên mọi thiết bị?',
  'progress.merge.confirm': 'Đưa lên tài khoản',
  'progress.merge.later': 'Để sau',
  'progress.merge.done': 'Đã đưa {n} câu sai lên tài khoản.',
  'progress.merge.kept':
    'Giữ lại {n} câu sai trên trình duyệt này: tài khoản chưa mở được quiz chứa các câu đó.',
  'progress.merge.failed': 'Chưa đưa lên được. Thử lại sau.',

  // P5-06 Hộp thoại dữ liệu của tài khoản (trang quiz)
  'progress.data.description':
    'Lưu trên tài khoản của bạn, đồng bộ mọi thiết bị. Admin xem được lịch sử làm bài.',
  'progress.data.deleteQuiz': 'Xoá tiến độ quiz này',
  'progress.data.deleteQuizTitle': 'Xoá tiến độ của quiz này?',
  'progress.data.deleteQuizBody':
    'Sẽ xoá mọi lượt làm, câu sai và đánh dấu của quiz này trên mọi thiết bị. Không hoàn tác được.',
  'progress.data.deleted': 'Đã xoá tiến độ của quiz này.',
  'progress.data.openMe': 'Xem toàn bộ tiến độ',
  'progress.data.prefsHeading': 'Tuỳ chọn trên máy này',
  'progress.data.prefsBody':
    'Tuỳ chọn ở màn Thiết lập và bài đang làm dở chỉ lưu trên trình duyệt này.',
  'progress.data.dangerHeading': 'Xoá tiến độ',
  'progress.data.failed': 'Không xoá được. Thử lại sau.',

  // P5-07 Trang /me
  'progress.me.title': 'Tiến độ của tôi',
  'progress.me.subtitle': 'Lượt làm bài, câu sai và bài đang đọc, đồng bộ trên mọi thiết bị.',
  'progress.nav': 'Tiến độ của tôi',
  'nav.progress': 'Tiến độ',
  'progress.loadFailed': 'Không tải được tiến độ',
  'progress.quizzes.title': 'Quiz đã làm',
  'progress.quizzes.empty': 'Bạn chưa làm quiz nào',
  'progress.quizzes.emptyBody': 'Làm bài khi đã đăng nhập, kết quả sẽ hiện ở đây.',
  'progress.quizzes.emptyOther': 'Chưa làm quiz nào',
  'progress.quiz.last': 'Gần nhất {pct}%',
  'progress.quiz.best': 'Tốt nhất {pct}%',
  'progress.quiz.attempts': '{n} lượt',
  'progress.quiz.noFinished': 'Chưa nộp lượt nào',
  'progress.quiz.wrongRemaining': '{n} câu sai còn lại',
  'progress.quiz.noWrong': 'Không còn câu sai',
  'progress.quiz.open': 'Mở quiz',
  'progress.quiz.retryWrong': 'Làm lại câu sai',
  'progress.quiz.flagged': '{n} câu đánh dấu',
  'progress.quiz.lastAt': 'Lần cuối',
  'progress.quiz.deleteOne': 'Xoá tiến độ của {title}',
  'progress.quiz.deleteOneTitle': 'Xoá tiến độ của “{title}”?',
  'progress.lessons.title': 'Bài đang đọc dở',
  'progress.lessons.empty': 'Không có bài nào đang đọc dở',
  'progress.lessons.doneCount': 'Đã đọc xong {n} bài',
  'progress.lesson.read': 'Đã đọc {pct}%',
  'progress.lesson.done': 'Đã đọc xong',
  'progress.lesson.open': 'Đọc tiếp',
  'progress.delete.all': 'Xoá dữ liệu của tôi',
  'progress.delete.allTitle': 'Xoá toàn bộ tiến độ?',
  'progress.delete.allBody':
    'Sẽ xoá mọi lượt làm bài, câu sai, đánh dấu và vị trí đọc của bạn trên mọi thiết bị. Không hoàn tác được.',
  'progress.delete.done': 'Đã xoá dữ liệu tiến độ.',
  'progress.delete.heading': 'Dữ liệu của tôi',
  'progress.delete.hint':
    'Xoá mọi lượt làm bài, câu sai, đánh dấu và vị trí đọc của bạn. Xoá tài khoản cũng xoá sạch tiến độ.',

  // P5-10c Quyền riêng tư
  'progress.privacy': 'Admin xem được lịch sử làm bài của bạn (điểm, câu sai, tiến độ đọc).',
  'progress.privacyMore': 'Tìm hiểu thêm',

  // P5-09 Tiến độ trên trang không gian
  'progress.space.best': 'Tốt nhất {pct}%',
  'progress.space.wrong': '{n} câu sai',
  'progress.space.seen': 'Đã làm {done}/{total} câu',
  'progress.space.read': 'Đã đọc {pct}%',
  'progress.space.done': 'Đã xong',

  // P5-10 Thống kê cho admin
  'progress.stats.attempts': 'Lượt làm',
  'progress.stats.users': 'Người làm',
  'progress.stats.avg': 'Điểm trung bình',
  'progress.stats.avgShort': 'Điểm TB',
  'progress.stats.none': 'Chưa có ai làm quiz này',
  'progress.stats.noneBody': 'Thống kê hiện khi có người đăng nhập và làm bài.',
  'progress.stats.topWrong': 'Câu sai nhiều nhất',
  'progress.stats.topWrongEmpty': 'Chưa có câu nào bị làm sai',
  'progress.stats.wrongCell': 'Sai {wrong}/{seen} lần',
  'progress.stats.stillWrong': '{n} người còn sai',
  'progress.stats.question': 'Câu {n}',
  'progress.stats.takers': 'Ai đã làm',
  'progress.stats.takersMore': 'Xem thêm (còn {n} người)',
  'progress.stats.takersEmpty': 'Chưa có ai làm quiz này',
  'progress.stats.takersAdminOnly':
    'Chỉ admin xem được danh sách từng người làm (quyền riêng tư của người học).',
  'progress.stats.examFlags':
    'Bài thi chấm ở máy chủ: {late} lượt nộp quá giờ, {unverified} lượt làm offline (không kiểm được thời gian). Vẫn được chấm và tính vào thống kê.',
  'progress.stats.col.question': 'Câu',
  'progress.stats.col.section': 'Phần',
  'progress.stats.col.stem': 'Đề',
  'progress.stats.col.wrongCount': 'Số lần sai',
  'progress.stats.col.stillWrong': 'Còn sai',
  'progress.stats.col.name': 'Người học',
  'progress.stats.col.attempts': 'Lượt',
  'progress.stats.col.last': 'Gần nhất',
  'progress.stats.col.best': 'Tốt nhất',
  'progress.stats.col.wrong': 'Câu sai còn lại',
  'progress.stats.col.lastAt': 'Lần cuối',
  'progress.stats.dash': '–',
} as const;
