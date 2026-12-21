// Chuỗi của thùng rác 30 ngày (P6-04, D-42): trang /admin/trash, xoá mục / không gian, trợ giúp.
// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const trash = {
  // Điều hướng, trang
  'trash.nav': 'Thùng rác',
  'trash.title': 'Thùng rác',
  'trash.intro':
    'Mục và không gian đã xoá nằm ở đây 30 ngày. Trong thời gian đó khôi phục được nguyên vẹn (câu hỏi, tiến độ học, file); quá hạn thì bị xoá vĩnh viễn.',
  'trash.view.label': 'Loại trong thùng rác',
  'trash.view.items': 'Mục ({count})',
  'trash.view.spaces': 'Không gian ({count})',
  'trash.listItems': 'Mục trong thùng rác',
  'trash.listSpaces': 'Không gian trong thùng rác',
  'trash.empty.items': 'Không có mục nào trong thùng rác',
  'trash.empty.itemsBody': 'Mục xoá ở tab Mục của một không gian sẽ nằm ở đây 30 ngày.',
  'trash.empty.spaces': 'Không có không gian nào trong thùng rác',
  'trash.empty.spacesBody':
    'Không gian chuyển vào thùng rác ở tab Xoá sẽ nằm ở đây 30 ngày. Chỉ chủ không gian và admin thấy.',
  'trash.inSpace': 'Trong {space}',
  'trash.deletedBy': '{name} xoá {time}',
  'trash.unknownActor': 'Tài khoản đã xoá',
  'trash.purgeAt': 'Tự xoá vĩnh viễn ngày {date}',
  'trash.purgeOverdue': 'Đã quá hạn, chờ job dọn',
  'trash.itemCount': '{count} mục',
  'trash.questionCount': '{count} câu',

  // Khôi phục
  'trash.restore': 'Khôi phục',
  'trash.restoreLabel': 'Khôi phục “{title}”',
  'trash.restoreTitle': 'Khôi phục “{title}”?',
  'trash.restoreItemBody':
    'Mục quay lại không gian ở trạng thái như lúc xoá (nháp hay đã xuất bản), cùng câu hỏi, tiến độ học và file.',
  'trash.restoreSpaceBody':
    'Không gian quay lại cùng mọi mục, mức truy cập và trạng thái như lúc xoá. Mục đã xoá riêng lẻ vẫn ở thùng rác.',
  'trash.restoreSlug': 'Slug khi khôi phục',
  'trash.restoreSlugHint':
    'Giữ nguyên nếu không cần đổi. Chỉ chữ thường không dấu, số và gạch nối.',
  'trash.restoreSubmit': 'Khôi phục',
  'trash.restored': 'Đã khôi phục “{title}”.',
  'trash.restoredOpen': 'Mở',

  // Xoá vĩnh viễn
  'trash.purge': 'Xoá vĩnh viễn',
  'trash.purgeLabel': 'Xoá vĩnh viễn “{title}”',
  'trash.purgeTitle': 'Xoá vĩnh viễn “{title}”?',
  'trash.purgeItemMessage':
    'Xoá hẳn mục cùng câu hỏi, lượt làm bài, tiến độ học, ghi chú và file của nó. Không hoàn tác được. Gõ slug {slug} để xác nhận.',
  'trash.purgeSpaceMessage':
    'Xoá hẳn không gian cùng mọi mục, câu hỏi, tiến độ học, ghi chú và file. Không hoàn tác được. Gõ slug {slug} để xác nhận.',
  'trash.purged': 'Đã xoá vĩnh viễn “{title}”.',

  // Dọn file trên R2 (admin)
  'trash.gc.cleaned': 'Đã dọn {count} file của nội dung đã xoá vĩnh viễn khỏi kho lưu trữ.',
  'trash.gc.failed':
    'Chưa dọn được {count} file trên kho lưu trữ. Sẽ thử lại lần sau mở trang này.',

  // Tab Mục của không gian: xoá = chuyển vào thùng rác, có hoàn tác
  'trash.item.move': 'Chuyển vào thùng rác',
  'trash.item.moveLabel': 'Chuyển “{title}” vào thùng rác',
  'trash.undo.moved': 'Đã chuyển “{title}” vào thùng rác.',
  'trash.undo.action': 'Hoàn tác',
  'trash.undo.dismiss': 'Đóng',
  'trash.undo.restored': 'Đã hoàn tác: “{title}” quay lại không gian.',
  'trash.undo.region': 'Hoàn tác xoá',

  // Tab Xoá của không gian
  'trash.space.title': 'Chuyển không gian vào thùng rác',
  'trash.space.body':
    'Không gian cùng mọi mục bị ẩn ngay với người học. Trong 30 ngày, chủ không gian hoặc admin khôi phục được ở trang Thùng rác; quá hạn thì bị xoá vĩnh viễn cùng file.',
  'trash.space.action': 'Chuyển vào thùng rác',
  'trash.space.confirmTitle': 'Chuyển “{title}” vào thùng rác?',
  'trash.space.confirmMessage':
    'Người học mất quyền xem ngay. Slug {slug} vẫn được giữ cho không gian này tới khi xoá vĩnh viễn.',
  'trash.space.done':
    'Đã chuyển “{title}” vào thùng rác. Khôi phục trong 30 ngày ở trang Thùng rác.',
  'trash.space.openTrash': 'Mở thùng rác',

  // Lỗi (015_trash)
  'trash.error.inTrash': 'Nội dung này đang nằm trong thùng rác. Khôi phục trước khi sửa.',
  'trash.error.spaceInTrash': 'Không gian đang nằm trong thùng rác. Khôi phục không gian trước.',
  'trash.error.slugInTrash':
    'Slug đang nằm trong thùng rác (một mục hoặc không gian đã xoá vẫn giữ nó). Khôi phục rồi đổi slug của nó, hoặc chọn slug khác.',
  'trash.error.notInTrash': 'Nội dung này không còn nằm trong thùng rác.',

  // Trợ giúp
  'trash.help.title': 'Thùng rác và khôi phục',
  'trash.help.intro':
    'Xoá mục hay không gian không xoá ngay: nội dung vào thùng rác 30 ngày, người học không thấy nữa nhưng mọi thứ còn nguyên.',
  'trash.help.items':
    'Xoá mục ở tab Mục của không gian: mục vào thùng rác, thanh "Hoàn tác" hiện vài giây để lấy lại ngay.',
  'trash.help.spaces':
    'Chuyển cả không gian vào thùng rác ở tab Xoá (chỉ chủ không gian hoặc admin). Mục bên trong đi theo không gian.',
  'trash.help.restore':
    'Trang Thùng rác: Khôi phục đưa nội dung về như lúc xoá, có thể đổi slug khi khôi phục. Mục chỉ khôi phục được khi không gian của nó còn sống.',
  'trash.help.locked':
    'Nội dung trong thùng rác không sửa được (báo "đang nằm trong thùng rác"). Slug của nó vẫn được giữ, nên mục / không gian mới không dùng trùng được.',
  'trash.help.purge':
    'Xoá vĩnh viễn (phải gõ lại slug) xoá hẳn câu hỏi, tiến độ học, ghi chú và file. Không hoàn tác được.',
  'trash.help.who':
    'Biên tập viên thấy mục của các không gian mình sửa được và không gian mình sở hữu; admin thấy hết.',
  'trash.help.open': 'Mở thùng rác',
} as const;
