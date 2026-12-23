// Chuỗi của trang tình trạng hệ thống (P6-23) và thống kê lượt xem không cookie (P6-24), D-47:
// trang /admin/status, tab Lượt xem của không gian, thẻ ở trang Tổng quan, mục trợ giúp.
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const ops = {
  // Trang tình trạng
  'ops.nav': 'Trạng thái',
  'ops.title': 'Trạng thái hệ thống',
  'ops.intro':
    'Máy chủ, sao lưu, cơ sở dữ liệu, lịch chạy định kỳ và các dịch vụ đi kèm. Chỉ admin xem được.',
  'ops.refresh': 'Làm mới',
  'ops.checkedAt': 'Kiểm lúc {time}',
  'ops.ok': 'Ổn',
  'ops.warn': 'Cần xem',
  'ops.fail': 'Lỗi',
  'ops.unknown': 'Chưa rõ',
  'ops.never': 'Chưa có',
  'ops.dateTime': '{date} {time}',

  // Máy chủ, bản build
  'ops.server.title': 'Máy chủ',
  'ops.server.time': 'Giờ máy chủ',
  'ops.server.skew': 'Đồng hồ máy chủ lệch với máy bạn {seconds} giây.',
  'ops.server.pg': 'Postgres',
  'ops.server.build': 'Bản web',
  'ops.server.buildValue': '{commit} · build {when}',
  'ops.server.buildUnknown': 'không rõ commit · build {when}',

  // Sao lưu, VPS (backup.sh ghi ops_status)
  'ops.backup.title': 'Sao lưu và VPS',
  'ops.backup.last': 'Lần sao lưu gần nhất',
  'ops.backup.missing':
    'Chưa có báo cáo sao lưu nào. backup.sh trên VPS ghi báo cáo sau mỗi lần sao lưu xong (cron 03:15 UTC).',
  'ops.backup.stale':
    'Báo cáo sao lưu đã cũ hơn 26 giờ: cron trên VPS có thể không chạy hoặc lần sao lưu gần nhất bị lỗi.',
  'ops.backup.dbSize': 'File database',
  'ops.backup.storageSize': 'File Storage',
  'ops.backup.disk': 'Ổ đĩa',
  'ops.backup.diskValue': 'đã dùng {pct}% · còn trống {free}',
  'ops.backup.diskHigh': 'Ổ đĩa VPS sắp đầy ({pct}%).',
  'ops.backup.containers': 'Container',
  'ops.backup.containersValue': '{up}/{total} đang chạy',
  'ops.backup.containersBad': 'Có vấn đề: {names}',
  'ops.r2.title': 'Sao lưu lên R2',
  'ops.r2.body':
    'Đóng gói database và Storage, mã hoá rồi đẩy lên R2 (studyvault/backups/). Máy chủ nhận yêu cầu trong khoảng 1 phút.',
  'ops.r2.button': 'Sao lưu lên R2',
  'ops.r2.requested': 'Đã gửi yêu cầu sao lưu.',
  'ops.r2.wait': 'Vừa sao lưu. Đợi {s} giây nữa rồi bấm lại.',
  'ops.r2.empty': 'Chưa có lần sao lưu lên R2 nào.',
  'ops.r2.status.pending': 'Đang chờ máy chủ',
  'ops.r2.status.running': 'Đang sao lưu',
  'ops.r2.status.done': 'Xong',
  'ops.r2.status.failed': 'Lỗi',
  'ops.r2.by': 'bởi {name}',
  'ops.r2.recent': 'Các lần gần nhất',

  // Dịch vụ
  'ops.services.title': 'Dịch vụ',
  'ops.services.r2': 'Kho file R2 (Edge Function files)',
  'ops.services.adminUsers': 'Edge Function admin-users',
  'ops.services.latency': '{ms} ms (cả đường đi {total} ms)',
  'ops.services.error': 'Lỗi: {code}',
  'ops.services.smtpOn': 'Gửi email: đã cấu hình SMTP',
  'ops.services.smtpOff': 'Gửi email: chưa cấu hình SMTP',
  'ops.services.sandbox': 'Trang HTML (Worker sandbox)',
  'ops.services.sandboxOff': 'Chưa cấu hình VITE_SANDBOX_ORIGIN: trang HTML chạy trong srcdoc.',
  'ops.services.sandboxOpen': 'Mở {origin} để kiểm tra',
  'ops.services.sandboxNote':
    'Trình duyệt không gọi thẳng được origin sandbox (CSP): bấm liên kết để thử bằng tay.',

  // Migration
  'ops.migrations.title': 'Migration',
  'ops.migrations.applied': 'Đã chạy trên server',
  'ops.migrations.appliedValue': '{count} file · mới nhất {id} ({when})',
  'ops.migrations.bundled': 'Bản web này cần',
  'ops.migrations.bundledValue': '{count} file',
  'ops.migrations.noBundle':
    'Bản build này không kèm danh sách migration (build không có repo backend).',
  'ops.migrations.missing': 'Server chưa chạy: {ids}',
  'ops.migrations.extra': 'Server có thêm (bản web cũ hơn database): {ids}',
  'ops.migrations.match': 'Khớp với bản web.',

  // Cơ sở dữ liệu
  'ops.db.title': 'Cơ sở dữ liệu',
  'ops.db.size': 'Dung lượng',
  'ops.db.counts': 'Số dòng',
  'ops.db.tables': 'Bảng lớn nhất',
  'ops.db.table': 'Bảng',
  'ops.db.tableSize': 'Dung lượng',
  'ops.db.tableRows': 'Dòng (ước tính)',
  'ops.db.count.profiles': 'Tài khoản',
  'ops.db.count.spaces': 'Không gian',
  'ops.db.count.items': 'Mục',
  'ops.db.count.questions': 'Câu hỏi',
  'ops.db.count.lessons': 'Bài học',
  'ops.db.count.item_files': 'File PDF / HTML',
  'ops.db.count.assets': 'Ảnh',
  'ops.db.count.attempts': 'Lượt làm bài',
  'ops.db.count.question_stats': 'Thống kê câu',
  'ops.db.count.annotations': 'Ghi chú, dấu trang',
  'ops.db.count.import_runs': 'Lần nhập',
  'ops.db.count.audit_logs': 'Dòng nhật ký',

  // pg_cron
  'ops.cron.title': 'Lịch chạy định kỳ',
  'ops.cron.unavailable': 'Không đọc được pg_cron (extension chưa cài?).',
  'ops.cron.empty': 'Chưa có job nào.',
  'ops.cron.job': 'Job',
  'ops.cron.schedule': 'Lịch (UTC)',
  'ops.cron.last': 'Lần chạy gần nhất',
  'ops.cron.failed7d': 'Lỗi 7 ngày',
  'ops.cron.inactive': 'Tạm tắt',
  'ops.cron.notRun': 'Chưa chạy',
  'ops.cron.status.succeeded': 'Thành công',
  'ops.cron.status.failed': 'Lỗi',
  'ops.cron.status.running': 'Đang chạy',
  'ops.cron.status.starting': 'Đang chạy',
  'ops.cron.status.other': '{status}',

  // File, hàng đợi dọn R2
  'ops.storage.title': 'File và hàng đợi dọn',
  'ops.storage.itemFiles': 'File PDF / HTML',
  'ops.storage.assets': 'Ảnh trong bài',
  'ops.storage.gc': 'Hàng đợi xoá file trên R2',
  'ops.storage.gcValue': '{count} file',
  'ops.storage.gcStuck': '{count} file xoá thử nhiều lần vẫn lỗi.',
  'ops.storage.gcOldest': 'Cũ nhất: {when}',

  // Lượt xem trên trang tình trạng
  'ops.viewsStatus.title': 'Thống kê lượt xem',
  'ops.viewsStatus.today': 'Lượt xem hôm nay (UTC)',
  'ops.viewsStatus.ipOk': 'Đang nhận IP người xem (lần gần nhất {when}).',
  'ops.viewsStatus.noIp':
    'Không nhận được IP người xem (header cf-connecting-ip / x-forwarded-for không tới Postgres): chỉ đếm lượt xem, không đếm người xem và không chống bơm lượt. Lần gần nhất {when}.',
  'ops.viewsStatus.none': 'Chưa có lượt xem nào được ghi.',

  // Tab Lượt xem của không gian
  'ops.views.tab': 'Lượt xem',
  'ops.views.intro':
    'Số lượt mở trang không gian và từng mục. Không tính lượt xem của người sửa được không gian, không tính bot. Không dùng cookie.',
  'ops.views.range': 'Khoảng thời gian',
  'ops.views.range30': '30 ngày',
  'ops.views.range90': '90 ngày',
  'ops.views.totalViews': 'Lượt xem',
  'ops.views.totalVisitors': 'Người xem theo ngày',
  'ops.views.visitorsHint':
    'Cộng số người xem khác nhau của từng ngày: một người xem ba ngày tính ba lần.',
  'ops.views.chart': 'Lượt xem theo ngày, {from} đến {to}',
  'ops.views.dayTip': '{date}: {views} lượt xem, {visitors} người xem',
  'ops.views.items': 'Theo mục',
  'ops.views.item': 'Mục',
  'ops.views.itemViews': 'Lượt xem',
  'ops.views.lastDay': 'Gần nhất',
  'ops.views.deletedItem': 'Mục đã xoá',
  'ops.views.empty': 'Chưa có lượt xem nào trong khoảng này.',
  'ops.views.utcNote': 'Ngày tính theo giờ UTC (7 giờ sáng giờ Việt Nam sang ngày mới).',

  // Thẻ ở trang Tổng quan
  'ops.top.title': 'Không gian xem nhiều',
  'ops.top.subtitle': '30 ngày gần nhất',
  'ops.top.empty': 'Chưa có lượt xem nào trong 30 ngày qua.',
  'ops.top.views': '{count} lượt xem',
  'ops.top.trashed': 'Trong thùng rác',
  'ops.top.status': 'Trạng thái hệ thống',

  // Trợ giúp
  'ops.help.title': 'Thống kê lượt xem',
  'ops.help.intro':
    'StudyVault đếm số lượt mở trang không gian và từng mục để người soạn biết nội dung nào được dùng. Không có quảng cáo, không gửi dữ liệu cho bên thứ ba.',
  'ops.help.noCookie':
    'Không dùng cookie hay bộ nhớ lâu dài của trình duyệt. Trình duyệt chỉ nhớ "đã báo trang này" trong phiên đang mở (sessionStorage), đóng tab là mất.',
  'ops.help.ip':
    'Địa chỉ IP không bao giờ được lưu nguyên dạng: máy chủ băm IP cùng một chuỗi ngẫu nhiên (muối) đổi mỗi ngày, chỉ để đếm người xem khác nhau trong ngày và chặn bơm lượt xem. Với IPv6, máy chủ chỉ dùng phần mạng /64.',
  'ops.help.retention':
    'Muối của một ngày bị xoá khi ngày đó kết thúc và mã băm sau 2 ngày (khi admin bật job dọn dẹp); chỉ sau khi muối bị xoá thì mới không ai nối được người xem của ngày đó với ngày khác. Muối và mã băm không nằm trong bản sao lưu. Số liệu tổng hợp theo ngày (chỉ là con số) giữ 400 ngày.',
  'ops.help.notCounted':
    'Không đếm: người sửa được không gian, admin, bot và công cụ tự động, nội dung bạn không có quyền xem.',
  'ops.help.who':
    'Biên tập viên xem số liệu ở tab Lượt xem của không gian mình sửa được; admin xem thêm danh sách không gian xem nhiều ở trang Tổng quan.',
} as const;
