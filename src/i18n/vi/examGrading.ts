// Chuỗi của bài thi chấm trên máy chủ (batch E, D-51): lỗi của start_exam / submit_exam /
// get_exam_review, trạng thái chấm, kho đáp án sau khi nộp. FA thêm khoá giao diện vào đây.
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const examGrading = {
  // Bảng lỗi (src/api/errors.ts: forbidden + detail, mã mới của 023)
  'examGrading.error.practiceNotAllowed':
    'Quiz này chỉ cho thi thử, không có chế độ luyện tập. Tải lại trang để làm bài thi.',
  'examGrading.error.examNotAllowed': 'Quiz này chỉ cho luyện tập, không có chế độ thi thử.',
  'examGrading.error.examServerOnly':
    'Bài thi của quiz này được chấm trên máy chủ. Tải lại trang rồi nộp lại.',
  'examGrading.error.accountsOnly': 'Chỉ tài khoản đã đăng nhập mới được thi quiz này.',
  'examGrading.error.secretQuiz': 'Quiz chỉ thi thử: chỉ người sửa được quiz mới xuất được đáp án.',
  'examGrading.error.duplicateDisabled':
    'Không gian này chưa cho nhân bản. Người quản lý không gian bật “Cho phép nhân bản” trong tab Truy cập.',
  'examGrading.error.expired': 'Bài thi bắt đầu quá 7 ngày trước nên không nộp được nữa.',
  'examGrading.error.notSubmitted': 'Bài thi chưa nộp nên chưa xem lại được.',
  'examGrading.error.noQuestions':
    'Danh sách câu của bài thi không hợp lệ hoặc không còn trong quiz. Hãy bắt đầu bài mới.',
  'examGrading.error.tooManySaves':
    'Bài thi này đã lưu nháp quá số lần cho phép nên không lưu thêm được.',
  // Giới hạn số lần nộp (rate_limited, detail = số giây phải chờ)
  'examGrading.rateLimitedIn': 'Bạn nộp quá nhiều lần. Thử lại sau {seconds} giây.',
  // Trạng thái chấm (màn kết quả của bài thi chấm trên máy chủ, FA)
  'examGrading.grading.title': 'Đang chấm bài',
  'examGrading.grading.body': 'Bài làm đang được gửi lên máy chủ để chấm.',
  'examGrading.grading.progress': 'Đang gửi bài: {sent} / {total} câu.',
  'examGrading.grading.answered':
    'Đã trả lời {answered} / {total} câu. Bài làm được giữ trên máy này cho tới khi có điểm.',
  'examGrading.waiting.title': 'Chờ có mạng để chấm',
  'examGrading.waiting.body':
    'Không gửi được bài lên máy chủ. Bài đã lưu trên máy, sẽ tự chấm khi có mạng (mở lại trang cũng được).',
  'examGrading.waiting.retry': 'Thử lại ngay',
  // Khách (không đăng nhập): trần 10 phiên thi / mạng / 24 giờ; kết quả giữ 12 giờ (023, 2026-12-22)
  'examGrading.guestLimit':
    'Khách chỉ làm được 10 bài thi mỗi ngày. Đăng nhập để làm tiếp, hoặc thử lại sau khoảng {wait}.',
  'examGrading.wait.hours': '{n} giờ',
  'examGrading.wait.minutes': '{n} phút',
  'examGrading.guestRetention': 'Kết quả của khách chỉ được giữ 12 giờ. Đăng nhập để lưu lâu dài.',
  'examGrading.limited.title': 'Đợi một chút rồi chấm',
  'examGrading.failed.title': 'Không chấm được bài này',
  'examGrading.failed.unknown': 'Máy chủ từ chối bài thi này.',
  'examGrading.failed.discard': 'Bỏ bài này',
  'examGrading.failed.retry': 'Thử chấm lại',
  'examGrading.gradedNotice': 'Bài thi vừa nộp đã có điểm.',
  'examGrading.pendingBlocksStart':
    'Bài thi đã nộp chưa có điểm. Chờ chấm xong hoặc bỏ bài đó rồi mới bắt đầu bài mới.',
  'examGrading.startRateLimited': 'Bạn bắt đầu bài thi quá nhiều lần. Thử lại sau {seconds} giây.',
  // Quiz cố định thời gian thi (D-68, 030_fixed_exam_time)
  'examGrading.fixed.time': '{n} phút, cố định',
  'examGrading.fixed.hint':
    'Giờ chạy trên máy chủ, tính cả khi bạn thoát trang hoặc mất mạng. Hết giờ bài tự nộp.',
  'examGrading.fixed.needOnline':
    'Quiz này cố định thời gian nên phải có mạng để bắt đầu. Kiểm tra mạng rồi thử lại.',
  'examGrading.fixed.startLost':
    'Chưa nhận được trả lời của máy chủ, đồng hồ có thể đã chạy. Có mạng thì bấm bắt đầu lại ngay để vào bài.',
  'examGrading.fixed.offlineStart':
    'Quiz này đã chuyển sang cố định thời gian, còn bài này bắt đầu khi không có mạng nên máy chủ không chấm được.',
  'examGrading.fixed.gone':
    'Bài thi này không còn trên máy chủ (bài của khách chỉ giữ 12 giờ). Bỏ bài này rồi bắt đầu bài mới.',
  'examGrading.fixed.blocksStart':
    'Bạn đang có bài thi chưa nộp và giờ vẫn chạy. Nộp bài đó rồi mới bắt đầu bài mới.',
  'examGrading.fixed.resumeNote': 'Giờ vẫn đang chạy.',
  'examGrading.fixed.exitBody':
    'Bài làm được giữ lại nhưng giờ vẫn chạy. Hết giờ bài tự nộp với các câu đã trả lời.',
  'examGrading.fixed.unsaved':
    'Chưa lưu được câu trả lời mới lên máy chủ. Bạn cứ làm tiếp, trang sẽ tự gửi lại; cần có mạng trước khi hết giờ để các câu này được tính.',
  'examGrading.fixed.autoHint':
    'Máy chủ nộp bài lúc hết giờ và chấm các câu trả lời đã lưu tới lúc đó.',
  // Quiz chỉ thi: server chỉ giao đề khi bấm Bắt đầu (D-74)
  'examGrading.paper.setupHint':
    'Đề chỉ hiện sau khi bấm Bắt đầu. Cần có mạng lúc bắt đầu và lúc nộp bài.',
  'examGrading.paper.needOnline':
    'Đang mất mạng nên chưa nhận được đề. Có mạng rồi hãy bấm Bắt đầu, giờ làm bài chưa chạy.',
  'examGrading.paper.startLost':
    'Chưa nhận được đề, nhưng giờ làm bài có thể đã chạy. Có mạng thì bấm Bắt đầu lại ngay: bạn vào đúng bài này, không mất thêm lượt.',
  'examGrading.paper.loadFailed': 'Câu trả lời của bạn vẫn còn. Có mạng lại, đề sẽ tự tải.',
  'examGrading.paper.goneTitle': 'Không còn đề của bài này',
  'examGrading.paper.goneReview':
    'Bài thi này không còn trên máy chủ nên không xem lại từng câu được. Điểm vẫn ở màn kết quả.',
  'examGrading.paper.back': 'Quay lại',
  // Màn kết quả / xem lại / kho đáp án theo công tắc showExplanationInExam
  'examGrading.result.late': 'Nộp trễ',
  'examGrading.result.lateHint': 'Bài nộp sau khi hết giờ hơn 2 phút: vẫn được chấm.',
  'examGrading.result.unverified': 'Làm khi mất mạng',
  'examGrading.result.unverifiedHint':
    'Bài bắt đầu lúc không có mạng nên thời gian làm bài do máy này báo.',
  'examGrading.result.scoreOnly':
    'Người soạn chưa cho xem đáp án sau khi nộp: chỉ có điểm và lựa chọn của bạn.',
  'examGrading.review.choicesOnly':
    'Người soạn chưa cho xem đáp án sau khi nộp: đây là lựa chọn của bạn, không có đúng / sai từng câu.',
  'examGrading.bank.revealsNote':
    'Chỉ hiện đáp án của các câu đã có trong bài thi bạn đã nộp. Câu khác mở sau khi bạn nộp một bài có câu đó.',
  'examGrading.bank.questionsNote': 'Người soạn chưa cho xem đáp án: kho chỉ có câu hỏi.',
  'examGrading.bank.answerLocked': 'Đáp án mở sau khi bạn nộp một bài thi có câu này.',
  'examGrading.setup.serverHint': 'Chấm trên máy chủ, cần mạng khi nộp bài.',
  'examGrading.setup.accountsOnly':
    'Chỉ tài khoản đã đăng nhập mới thi được quiz này. Đăng nhập để làm bài thi.',
  // Thẻ trên màn Thiết lập khi còn bài thi đã nộp (chờ chấm / không chấm được / vừa có điểm)
  'examGrading.setup.pendingTitle': 'Bài thi đã nộp đang chờ chấm',
  'examGrading.setup.pendingBody':
    'Bài làm được giữ trên máy này cho tới khi có điểm. Xem tình trạng chấm trước khi bắt đầu bài mới.',
  'examGrading.setup.failedTitle': 'Bài thi đã nộp không chấm được',
  'examGrading.setup.failedBody': 'Mở để xem lý do, thử chấm lại hoặc bỏ bài này.',
  'examGrading.setup.gradedTitle': 'Bài thi vừa nộp đã có điểm',
  'examGrading.setup.gradedBody': 'Máy chủ đã chấm xong bài thi bạn vừa nộp.',
  'examGrading.setup.openPending': 'Xem tình trạng',
  'examGrading.setup.openResult': 'Xem kết quả',
  // Bài đã nộp (D-75): ?view=history, trang /me
  'examGrading.history.title': 'Bài đã nộp',
  'examGrading.history.meTitle': 'Bài thi đã nộp',
  'examGrading.history.open': 'Bài đã nộp ({n})',
  'examGrading.history.submittedAt': 'Nộp lúc {time}, {date}',
  'examGrading.history.counts': '{wrong} sai · {blank} bỏ trống',
  'examGrading.history.more': 'Xem thêm {n} bài',
  'examGrading.history.partial': 'Chỉ hiện {shown} bài mới nhất trong {total} bài.',
  'examGrading.history.empty': 'Chưa nộp bài thi nào',
  'examGrading.history.emptyBody': 'Bài thi bạn nộp khi đã đăng nhập sẽ nằm ở đây.',
  'examGrading.history.signInTitle': 'Đăng nhập để xem bài đã nộp',
  'examGrading.history.signInBody': 'Bài đã nộp được lưu theo tài khoản, mở lại được trên mọi máy.',
  'examGrading.history.lockedBody': 'Nộp bài đang làm rồi mới xem lại được bài cũ của quiz này.',
  'examGrading.history.goneTitle': 'Không tìm thấy bài này',
  'examGrading.history.goneBody':
    'Bài đã bị xoá, thuộc tài khoản khác, hoặc bạn không còn xem được quiz này.',
  'examGrading.history.removed': '{n} câu đã bị gỡ khỏi quiz nên không hiện ở đây.',
  'examGrading.history.changed':
    '{n} câu đã được sửa đáp án sau khi bạn nộp. Điểm và dấu đúng / sai là theo đáp án lúc nộp.',
} as const;
