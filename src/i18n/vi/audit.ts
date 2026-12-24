// Chuỗi của nhật ký thao tác (P6-03, D-43): trang /admin/audit, tab Nhật ký của không gian, trợ giúp.
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const audit = {
  // Điều hướng, trang
  'audit.nav': 'Nhật ký',
  'audit.tab': 'Nhật ký',
  'audit.title': 'Nhật ký thao tác',
  'audit.intro':
    'Mọi thay đổi nội dung, quyền và cài đặt do hệ thống tự ghi lại: ai làm, lúc nào, đổi gì. Không ai sửa hay xoá được nhật ký.',
  'audit.tabIntro':
    'Các thay đổi trong không gian này: mục, câu hỏi, bài học, file, thành viên, mật khẩu. Biên tập viên của không gian cũng xem được.',

  // Bộ lọc
  'audit.filter.label': 'Lọc nhật ký',
  'audit.filter.entity': 'Loại dữ liệu',
  'audit.filter.action': 'Hành động',
  'audit.filter.space': 'Không gian',
  'audit.filter.from': 'Từ ngày',
  'audit.filter.to': 'Đến ngày',
  'audit.filter.all': 'Tất cả',
  'audit.filter.clear': 'Xoá bộ lọc',
  'audit.filter.actor': 'Người làm: {name}',
  'audit.filter.removeActor': 'Bỏ lọc theo người làm',
  'audit.filter.byActor': 'Chỉ xem thao tác của {name}',
  'audit.filter.bySpace': 'Chỉ xem không gian {space}',
  'audit.filter.badRange': 'Ngày bắt đầu đang sau ngày kết thúc.',

  // Hành động
  'audit.action.insert': 'Thêm',
  'audit.action.update': 'Sửa',
  'audit.action.delete': 'Xoá',
  'audit.action.trash': 'Chuyển vào thùng rác',
  'audit.action.restore': 'Khôi phục',
  'audit.action.publish': 'Xuất bản',
  'audit.action.unpublish': 'Gỡ xuất bản',
  'audit.action.password_change': 'Đổi mật khẩu',
  'audit.action.bulk_insert': 'Thêm hàng loạt',
  'audit.action.bulk_update': 'Sửa hàng loạt',
  'audit.action.bulk_delete': 'Xoá hàng loạt',
  'audit.action.undo': 'Hoàn tác lần nhập',

  // Loại dữ liệu
  'audit.entity.spaces': 'Không gian',
  'audit.entity.items': 'Mục',
  'audit.entity.quizzes': 'Cài đặt quiz',
  'audit.entity.quiz_sections': 'Phần của quiz',
  'audit.entity.questions': 'Câu hỏi',
  'audit.entity.lessons': 'Bài học',
  'audit.entity.links': 'Liên kết',
  'audit.entity.item_files': 'File của mục',
  'audit.entity.assets': 'Ảnh',
  'audit.entity.space_members': 'Thành viên không gian',
  'audit.entity.space_secrets': 'Mật khẩu không gian',
  'audit.entity.import_runs': 'Lần nhập',
  'audit.entity.invite_codes': 'Mã mời',
  'audit.entity.profiles': 'Tài khoản',
  'audit.entity.site_settings': 'Cài đặt site',
  'audit.entity.prompt_overrides': 'Mẫu prompt',

  // Người làm
  'audit.actor.system': 'Hệ thống',
  'audit.actor.unknown': 'Tài khoản không rõ tên',
  'audit.role.system': 'hệ thống',
  'audit.role.visitor': 'khách',
  'audit.role.anonymous': 'phiên ẩn danh',
  'audit.role.member': 'thành viên',
  'audit.role.editor': 'biên tập viên',
  'audit.role.admin': 'admin',

  // Danh sách
  'audit.list': 'Các dòng nhật ký',
  'audit.empty': 'Chưa có dòng nhật ký nào',
  'audit.emptyBody': 'Thay đổi nội dung, quyền và cài đặt sẽ hiện ở đây ngay khi có người làm.',
  'audit.emptyFiltered': 'Không có dòng nào khớp bộ lọc',
  'audit.emptyFilteredBody': 'Thử bỏ bớt bộ lọc hoặc mở rộng khoảng ngày.',
  'audit.loadMore': 'Tải thêm',
  'audit.end': 'Đã hiện hết nhật ký.',
  'audit.spaceDeleted': 'Không gian đã xoá',
  'audit.spaceTrashed': '{title} (trong thùng rác)',
  'audit.inSpace': 'Trong {space}',
  'audit.withRole': '{name} ({role})',

  // Chi tiết thay đổi
  'audit.diff.show': 'Xem chi tiết',
  'audit.diff.hide': 'Ẩn chi tiết',
  'audit.diff.region': 'Chi tiết thay đổi',
  'audit.diff.field': 'Trường',
  'audit.diff.before': 'Trước',
  'audit.diff.after': 'Sau',
  'audit.diff.value': 'Giá trị',
  'audit.diff.empty': 'Không có chi tiết.',
  'audit.diff.text': '{len} ký tự',
  'audit.diff.textHint':
    'Nội dung dài chỉ lưu độ dài và mã băm, không lưu nguyên văn. Mã băm khác nhau nghĩa là nội dung đã đổi.',
  'audit.diff.truncated':
    'Thay đổi quá lớn ({size}) nên nhật ký chỉ lưu tên các trường đã đổi: {keys}.',
  'audit.diff.bulk': '{count} dòng trong một lần ghi',
  'audit.diff.sampleNumbers': 'Câu số: {list}',
  'audit.diff.sampleKeys': 'Phần: {list}',
  'audit.diff.more': '{list} …',
  'audit.diff.fields': 'Trường đã đổi: {list}',
  'audit.diff.password':
    'Mật khẩu của không gian đã được đặt hoặc đổi. Nhật ký không bao giờ lưu mật khẩu hay mã băm của nó.',
  'audit.diff.passwordAccount':
    'Admin đã đặt lại mật khẩu của tài khoản này. Nhật ký không bao giờ lưu mật khẩu hay mã băm của nó.',
  'audit.diff.passwordCleared': 'Mật khẩu của không gian đã được gỡ.',
  'audit.diff.undo': 'Hoàn tác lần nhập kiểu {mode} (nhập lúc {time}).',
  'audit.diff.undoStats': 'Lần nhập đó: thêm {inserted}, sửa {updated}, xoá {deleted} câu.',
  'audit.diff.null': '(trống)',
  'audit.diff.yes': 'Có',
  'audit.diff.no': 'Không',

  // Trợ giúp
  'audit.help.title': 'Nhật ký thao tác',
  'audit.help.intro':
    'StudyVault tự ghi lại mọi thay đổi quan trọng ngay trong cơ sở dữ liệu, kể cả thay đổi không đi qua trang web. Việc hệ thống tự chạy (dọn dẹp định kỳ, bảo trì) hiện người làm là “Hệ thống”.',
  'audit.help.what':
    'Được ghi: tạo / sửa / xoá không gian và mục, chuyển vào thùng rác, khôi phục, xuất bản, câu hỏi và phần của quiz (gộp một dòng cho mỗi lần ghi, ví dụ nhập 1000 câu là một dòng), bài học, file, ảnh, thành viên, đổi mật khẩu không gian, hoàn tác lần nhập, mã mời, vai trò / khoá / tên tài khoản, admin tạo tài khoản, mời qua email, đặt lại mật khẩu hoặc xác nhận email hộ, cài đặt site, mẫu prompt.',
  'audit.help.notLogged':
    'Không ghi: lượt làm bài, tiến độ học, ôn tập, dấu trang, ghi chú cá nhân và lần truy cập gần nhất. Đổi thứ tự hay thời điểm sửa đơn thuần cũng không ghi.',
  'audit.help.privacy':
    'Nhật ký không chép nguyên văn nội dung dài (thân bài, đề câu hỏi, giải thích, ghi chú, mẫu prompt), chỉ lưu độ dài và mã băm. Mật khẩu và mã băm mật khẩu không bao giờ vào nhật ký.',
  'audit.help.retention':
    'Nhật ký được giữ khoảng 180 ngày; dòng cũ hơn có thể được dọn bớt. Không ai sửa hay xoá tay được.',
  'audit.help.who':
    'Admin xem toàn bộ ở Quản trị → Nhật ký. Biên tập viên xem nhật ký của không gian mình sửa được ở tab Nhật ký của không gian đó.',
  'audit.help.open': 'Mở nhật ký',
} as const;
