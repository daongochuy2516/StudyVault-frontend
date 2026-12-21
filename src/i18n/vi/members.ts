// Chuỗi của biên tập viên, không gian được mời, tab Thành viên (Phase 6 W1, D-36).
export const members = {
  // Tab Thành viên
  'members.tab': 'Thành viên',
  'members.title': 'Thành viên không gian',
  'members.intro':
    'Mời tài khoản vào xem (khi không gian ở mức "Được mời") hoặc cùng sửa nội dung. Chủ không gian luôn có toàn quyền.',
  'members.listLabel': 'Danh sách thành viên',
  'members.role.owner': 'Chủ không gian',
  'members.role.editor': 'Cùng sửa',
  'members.role.viewer': 'Được xem',
  'members.role.editorHint':
    'Sửa nội dung: thông tin, mục, câu hỏi, bài học, ảnh. Không đổi được quyền truy cập, không xuất bản, không xoá.',
  'members.role.viewerHint': 'Xem nội dung khi không gian ở mức "Được mời".',
  'members.you': '(bạn)',
  'members.disabled': 'Bị khoá',
  'members.empty': 'Chưa mời ai',
  'members.emptyBody': 'Thêm người bằng email tài khoản của họ ở ô phía trên.',
  'members.manageOnly': 'Chỉ chủ không gian hoặc admin thêm, đổi vai trò hay gỡ thành viên.',
  'members.notRestricted':
    'Không gian đang không ở mức "Được mời", nên vai trò "Được xem" chưa có tác dụng. Người "Cùng sửa" thì vẫn sửa được.',
  'members.add.title': 'Thêm người',
  'members.add.email': 'Email tài khoản',
  'members.add.emailHint':
    'Người đó phải có tài khoản đang hoạt động. Chưa có thì nhờ admin tạo mã mời gắn không gian này.',
  'members.add.role': 'Vai trò',
  'members.add.submit': 'Thêm',
  'members.add.emailRequired': 'Nhập email tài khoản.',
  'members.add.added': 'Đã thêm {email}.',
  'members.add.updated': 'Đã cập nhật vai trò của {email}.',
  'members.add.notFound': 'Không có tài khoản đang hoạt động nào dùng email này.',
  'members.add.notEditor':
    'Tài khoản này chưa phải biên tập viên. Nhờ admin đổi vai trò trước, hoặc thêm với vai trò "Được xem".',
  'members.add.isOwner': 'Đây là chủ không gian, đã có toàn quyền.',
  'members.roleLabel': 'Vai trò của {name}',
  'members.roleChanged': 'Đã đổi vai trò của {name}.',
  'members.remove': 'Gỡ',
  'members.removeLabel': 'Gỡ {name} khỏi không gian',
  'members.removeTitle': 'Gỡ {name} khỏi không gian?',
  'members.removeMessage': 'Người này mất quyền ngay. Tiến độ học của họ vẫn được giữ.',
  'members.removed': 'Đã gỡ {name}.',

  // Tab Truy cập, trang sửa không gian
  'members.access.coEditorHint':
    'Chỉ chủ không gian hoặc admin đổi được mức truy cập, mật khẩu, hiện ở trang chủ và xuất bản.',
  'members.visibility.restrictedHint':
    'Chỉ tài khoản được mời ở tab Thành viên (hoặc đăng ký bằng mã mời gắn không gian này) mới xem được.',
  'members.visibility.privateHint':
    'Chỉ admin và người sửa được không gian thấy. Người khác mở link sẽ gặp trang 404.',
  'members.editor.manageOnly': 'Chỉ chủ không gian hoặc admin',
  'members.spaces.coEdit': 'Được mời sửa',
  'members.spaces.editorEmptyBody':
    'Tạo không gian mới, hoặc nhờ chủ một không gian mời bạn cùng sửa ở tab Thành viên của họ.',

  // Menu, điều hướng
  'members.nav.editor': 'Biên tập',

  // Mã mời gắn không gian
  'members.invite.space': 'Vào không gian khi đăng ký',
  'members.invite.spaceNone': 'Không gắn không gian',
  'members.invite.spaceHint':
    'Người đăng ký bằng mã này tự được thêm vào không gian đã chọn (vai trò "Được xem").',
  'members.invite.spaceLoading': 'Đang tải danh sách không gian…',
  'members.invite.spaceBadge': 'Vào: {title}',
  'members.invite.spaceUnknown': 'Vào một không gian',

  // Lỗi
  'members.error.ownerImplicit': 'Không gỡ được chủ không gian: quyền của chủ là mặc định.',
  'members.error.notEditorAccount':
    'Tài khoản này chưa phải biên tập viên nên không cùng sửa được.',

  // /help
  'members.help.title': 'Biên tập viên và không gian được mời',
  'members.help.intro':
    'Ngoài admin, tài khoản có vai trò biên tập viên cũng soạn được nội dung, nhưng chỉ trong không gian của mình hoặc không gian được mời sửa.',
  'members.help.editor':
    'Biên tập viên tạo được không gian mới và trở thành chủ không gian đó: sửa nội dung, đổi mức truy cập, đặt mật khẩu, xuất bản, mời người khác, xoá.',
  'members.help.coEditor':
    'Người được mời "Cùng sửa" chỉ sửa nội dung (thông tin, mục, câu hỏi, bài học, ảnh, nhập bằng AI). Mức truy cập, mật khẩu, xuất bản và xoá vẫn là việc của chủ không gian hoặc admin.',
  'members.help.restricted':
    'Không gian mức "Được mời" chỉ mở cho tài khoản có trong tab Thành viên. Người khác đăng nhập vào sẽ thấy báo "không có quyền".',
  'members.help.invite':
    'Admin có thể tạo mã mời gắn sẵn một không gian: ai đăng ký bằng mã đó tự vào không gian, vai trò "Được xem".',
  'members.help.listed':
    'Ẩn khỏi trang chủ không phải là bảo mật: ai có link vẫn mở được trang khoá. Muốn giới hạn người xem thì dùng mức "Được mời", "Thành viên" hoặc "Mật khẩu".',
  'members.help.revoke':
    'Gỡ một người hay hạ vai trò thì họ mất quyền ngay ở lần tải trang kế tiếp; tiến độ học của họ vẫn giữ.',
  'members.help.open': 'Mở danh sách không gian',
} as const;
