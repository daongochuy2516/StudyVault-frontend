// Chuỗi của trình đọc mở rộng (Phase 6, W8): chế độ trang A4 (P6-13), đọc to (P6-15), dấu trang
// (P6-17, 014_annotations), mục trợ giúp "Đọc bài".
export const readerExtras = {
  // Chế độ trang A4
  'paged.mode': 'Đang xem dạng trang A4',
  'paged.toPaged': 'Xem dạng trang A4',
  'paged.toFlow': 'Xem liền mạch',
  'paged.toPagedShort': 'Dạng trang A4',
  'paged.spread': 'Hai trang cạnh nhau',
  'paged.single': 'Một trang',
  'paged.print': 'In / Lưu PDF',
  'paged.sheet': 'Trang {n} / {total}',

  // Đọc to
  'readAloud.open': 'Đọc to bài này',
  'readAloud.close': 'Tắt đọc to',
  'readAloud.region': 'Đọc to',
  'readAloud.progress': 'Đang đọc câu {current} / {total}',
  'readAloud.finished': 'Đã đọc hết bài',
  'readAloud.nothing': 'Không có chữ nào để đọc',
  'readAloud.pause': 'Tạm dừng',
  'readAloud.resume': 'Đọc tiếp',
  'readAloud.restart': 'Đọc lại từ mục đã chọn',
  'readAloud.stop': 'Dừng đọc',
  'readAloud.rate': 'Tốc độ đọc: {rate}',
  'readAloud.rateNext': 'Đổi sang {rate}',
  'readAloud.noVoice':
    'Máy này không có giọng tiếng Việt nên đang đọc bằng giọng mặc định. Cài giọng tiếng Việt trong cài đặt hệ điều hành để nghe rõ hơn.',

  // Dấu trang
  'bookmarks.title': 'Dấu trang',
  'bookmarks.open': 'Dấu trang ({n})',
  'bookmarks.loading': 'Đang tải dấu trang…',
  'bookmarks.empty': 'Chưa có dấu trang nào trong mục này.',
  'bookmarks.added': 'Đã thêm dấu trang',
  'bookmarks.removed': 'Đã bỏ dấu trang',
  'bookmarks.delete': 'Xoá dấu trang “{label}”',
  'bookmarks.lessonTop': 'Đầu bài',
  'bookmarks.addHeading': 'Đánh dấu “{heading}”',
  'bookmarks.removeHeading': 'Bỏ dấu trang “{heading}”',
  'bookmarks.headingMissing': 'Mục này không còn trong bài (mở sẽ về đầu bài)',
  'bookmarks.addPage': 'Đánh dấu trang {page}',
  'bookmarks.removePage': 'Bỏ dấu trang {page}',
  'bookmarks.pdfPage': 'Trang {page}',
  'bookmarks.pdfPageOf': 'Trang {page} / {total}',
  'bookmarks.pageMissing': 'Tài liệu không còn trang này (mở sẽ tới trang cuối)',
  'bookmarks.guestNote':
    'Bạn chưa đăng nhập: dấu trang chỉ lưu trên trình duyệt này và mất khi xoá dữ liệu trình duyệt.',
  'bookmarks.privateNote':
    'Dấu trang lưu trong tài khoản, chỉ bạn xem được (kể cả admin cũng không).',

  // Lỗi (014_annotations)
  'error.invalidAnnotation': 'Vị trí dấu trang / ghi chú không hợp lệ.',
  'error.annotationLimit': 'Mục này đã có quá nhiều dấu trang / ghi chú. Hãy xoá bớt.',
  'error.annotationItemType': 'Chỉ bài học và PDF mới có dấu trang / ghi chú.',
  'error.storageUnavailable':
    'Trình duyệt không cho lưu dữ liệu (chế độ riêng tư hoặc hết chỗ). Đăng nhập để lưu trên tài khoản.',

  // Trợ giúp: mục "Đọc bài"
  'help.reader.title': 'Đọc bài: trang A4, đọc to, dấu trang',
  'help.reader.intro':
    'Các công cụ nằm trên thanh công cụ của bài học (và của trình xem PDF với dấu trang).',
  'help.reader.paged':
    'Trang A4: nút “Xem dạng trang A4” chia bài thành từng tờ ở chỗ người soạn đặt ngắt trang. Bài để chế độ trang thì mở sẵn như vậy. Từ màn hình 1280px có thể xem hai trang cạnh nhau. Tờ dài hơn khổ A4 thì kéo dài ra, không tự chia. Trên điện thoại, nút “Dạng trang A4” nằm ngay dưới tiêu đề bài.',
  'help.reader.print':
    'In / Lưu PDF: mở hộp thoại in của trình duyệt, mỗi tờ một trang A4 (lề 15 mm). Chọn “Lưu dưới dạng PDF” để có file.',
  'help.reader.readAloud':
    'Đọc to: đọc từ mục đang xem, tô câu đang đọc, đổi được tốc độ. Bỏ qua khối code; công thức chỉ đọc khi có mô tả; ảnh đọc chú thích. Chuyển tab là tạm dừng (bấm “Đọc tiếp” để đọc tiếp từ câu đó); rời bài là dừng hẳn. Trình duyệt không hỗ trợ thì không có nút.',
  'help.reader.bookmarks':
    'Dấu trang: đánh dấu mục đang đọc (bài học) hoặc trang đang xem (PDF), mở lại từ danh sách “Dấu trang”.',
  'help.reader.privacy':
    'Dấu trang và ghi chú của bạn là riêng tư: kể cả admin cũng không xem được. Nếu bạn mất quyền xem không gian, chúng bị ẩn (không ai đọc được trích dẫn nội dung) cho tới khi bạn có quyền lại.',
  'help.reader.guest': 'Chưa đăng nhập thì dấu trang chỉ lưu trên trình duyệt đang dùng.',
} as const;
