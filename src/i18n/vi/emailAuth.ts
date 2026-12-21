// Chuỗi của nhóm tính năng email (Phase 6 W14, P6-06, D-48): quên mật khẩu, đặt lại mật khẩu,
// trang chào mừng của người được mời, mời qua email ở trang Người dùng.
export const emailAuth = {
  // /forgot-password
  'emailAuth.forgot.title': 'Quên mật khẩu',
  'emailAuth.forgot.subtitle':
    'Nhập email tài khoản, StudyVault gửi cho bạn liên kết đặt mật khẩu mới.',
  'emailAuth.forgot.submit': 'Gửi liên kết',
  'emailAuth.forgot.sentTitle': 'Kiểm tra hộp thư',
  'emailAuth.forgot.sentBody':
    'Nếu {email} có tài khoản, liên kết đặt lại mật khẩu đã được gửi tới đó. Liên kết dùng được một lần, trong 1 giờ.',
  'emailAuth.forgot.spamHint':
    'Không thấy thư? Xem thư mục Spam hoặc Quảng cáo, đợi một phút rồi gửi lại.',
  'emailAuth.forgot.again': 'Gửi lại',
  'emailAuth.forgot.offBody':
    'Trang này chưa gửi email được. Liên hệ admin để đặt lại mật khẩu cho bạn.',
  'emailAuth.backToLogin': 'Về trang đăng nhập',

  // Ô mật khẩu mới (dùng chung cho /welcome và /reset-password)
  'emailAuth.password.new': 'Mật khẩu mới',
  'emailAuth.password.confirm': 'Nhập lại mật khẩu',
  'emailAuth.password.hint': 'Từ 8 đến 72 ký tự.',
  'emailAuth.password.short': 'Mật khẩu cần ít nhất 8 ký tự.',
  'emailAuth.password.long': 'Mật khẩu dài tối đa 72 ký tự.',
  'emailAuth.password.mismatch': 'Hai lần nhập không khớp.',
  'emailAuth.password.account': 'Tài khoản: {email}',

  // /reset-password
  'emailAuth.reset.title': 'Đặt mật khẩu mới',
  'emailAuth.reset.subtitle': 'Chọn mật khẩu mới cho tài khoản của bạn.',
  'emailAuth.reset.submit': 'Lưu mật khẩu',
  'emailAuth.reset.success': 'Đã đổi mật khẩu. Bạn đang đăng nhập.',
  'emailAuth.reset.signedInTitle': 'Bạn đang đăng nhập',
  'emailAuth.reset.signedInBody': 'Muốn đổi mật khẩu thì vào trang Tài khoản.',
  'emailAuth.reset.toAccount': 'Mở trang Tài khoản',

  // /welcome
  'emailAuth.welcome.title': 'Chào mừng đến StudyVault',
  'emailAuth.welcome.subtitle':
    'Đặt mật khẩu để lần sau đăng nhập bằng email và mật khẩu. Bước này bắt buộc.',
  'emailAuth.welcome.hello': 'Xin chào {name}!',
  'emailAuth.welcome.submit': 'Đặt mật khẩu và bắt đầu',
  'emailAuth.welcome.success': 'Đã đặt mật khẩu. Chào mừng bạn!',
  'emailAuth.welcome.readyTitle': 'Tài khoản đã sẵn sàng',
  'emailAuth.welcome.readyBody': 'Bạn đã đăng nhập. Đổi mật khẩu bất cứ lúc nào ở trang Tài khoản.',
  'emailAuth.welcome.toHome': 'Về trang chủ',

  // Link hỏng / hết hạn
  'emailAuth.link.invalidTitle': 'Liên kết không dùng được',
  'emailAuth.link.expired':
    'Liên kết đã hết hạn hoặc đã được dùng. Mỗi liên kết chỉ dùng một lần, trong 1 giờ.',
  'emailAuth.link.invalid':
    'Không tìm thấy liên kết hợp lệ. Hãy mở đúng liên kết mới nhất trong email.',
  'emailAuth.link.requestNew': 'Gửi liên kết mới',
  'emailAuth.link.askAdmin': 'Nhờ admin gửi lại liên kết mời cho bạn.',
  'emailAuth.link.askAdminReset': 'Liên hệ admin để được đặt lại mật khẩu.',

  // /auth/confirm: màn xác nhận trước khi dùng link trong thư (10 §4b, D-58)
  'emailAuth.confirm.recovery.title': 'Đặt mật khẩu qua liên kết',
  'emailAuth.confirm.recovery.body':
    'Liên kết này đăng nhập vào tài khoản nhận thư để đặt mật khẩu mới (đặt lại mật khẩu, hoặc lời mời của admin).',
  'emailAuth.confirm.recovery.submit': 'Tiếp tục đặt mật khẩu',
  'emailAuth.confirm.invite.title': 'Nhận lời mời',
  'emailAuth.confirm.invite.body':
    'Liên kết này đăng nhập vào tài khoản được mời để bạn đặt mật khẩu.',
  'emailAuth.confirm.invite.submit': 'Nhận lời mời',
  'emailAuth.confirm.magiclink.title': 'Đăng nhập bằng liên kết',
  'emailAuth.confirm.magiclink.body': 'Liên kết này đăng nhập vào tài khoản nhận thư.',
  'emailAuth.confirm.magiclink.submit': 'Đăng nhập',
  'emailAuth.confirm.signup.title': 'Xác nhận email',
  'emailAuth.confirm.signup.body':
    'Liên kết này xác nhận email, kích hoạt tài khoản rồi đăng nhập vào tài khoản đó.',
  'emailAuth.confirm.signup.submit': 'Xác nhận email',
  'emailAuth.confirm.emailChange.title': 'Xác nhận đổi email',
  'emailAuth.confirm.emailChange.body': 'Liên kết này xác nhận địa chỉ email mới của tài khoản.',
  'emailAuth.confirm.emailChange.submit': 'Xác nhận',
  'emailAuth.confirm.target': 'Liên kết này dành cho',
  'emailAuth.confirm.notice':
    'Liên kết chỉ được dùng khi bạn bấm nút. Chỉ tiếp tục nếu email trên là của bạn và chính bạn vừa yêu cầu hoặc vừa được mời: liên kết do người khác gửi có thể đăng nhập bạn vào tài khoản của họ.',
  'emailAuth.confirm.cancel': 'Huỷ',
  'emailAuth.confirm.conflictTitle': 'Bạn đang đăng nhập',
  'emailAuth.confirm.conflictBody':
    'Thiết bị này đang đăng nhập {who}. Dùng liên kết sẽ đăng xuất tài khoản này rồi đăng nhập vào tài khoản nhận thư.',
  'emailAuth.confirm.someAccount': 'một tài khoản',
  'emailAuth.confirm.signOutContinue': 'Đăng xuất và tiếp tục',
  'emailAuth.confirm.keepSession': 'Huỷ, giữ tài khoản này',
  'emailAuth.confirm.offTitle': 'Chưa nhận liên kết qua email',
  'emailAuth.confirm.offBody':
    'Trang này chưa bật đăng nhập qua email nên không dùng được liên kết. Liên hệ admin.',
  'emailAuth.confirm.errorTitle': 'Chưa dùng được liên kết',
  'emailAuth.confirm.retry': 'Thử lại',
  'emailAuth.confirm.invitedHint': 'Liên kết mời của admin hết hạn thì nhờ admin gửi lại.',
  'emailAuth.confirm.signedOutNote': 'Bạn đã được đăng xuất khỏi tài khoản trước đó.',
  'emailAuth.confirm.doneTitle': 'Đã xác nhận',
  'emailAuth.confirm.doneBody':
    'Liên kết đã được dùng. Nếu được yêu cầu, mở tiếp liên kết gửi tới email còn lại; xong thì đăng nhập như thường.',
  'emailAuth.confirm.signedIn': 'Đã đăng nhập: {email}',

  // /signup khi bật xác nhận email
  'emailAuth.signup.checkTitle': 'Kiểm tra hộp thư',
  'emailAuth.signup.checkBody':
    'Đã gửi liên kết xác nhận tới {email}. Bấm liên kết trong thư để kích hoạt tài khoản.',

  // Mời qua email (trang Người dùng)
  'emailAuth.invite.button': 'Mời qua email',
  'emailAuth.invite.title': 'Mời qua email',
  'emailAuth.invite.description':
    'Tạo tài khoản rồi gửi liên kết để người được mời tự đặt mật khẩu. Không cần mã mời, chạy được cả khi đang tạm dừng đăng ký.',
  'emailAuth.invite.email': 'Email người được mời',
  'emailAuth.invite.name': 'Tên hiển thị',
  'emailAuth.invite.role': 'Vai trò',
  'emailAuth.invite.roleHint': 'Muốn phong admin thì mời trước, rồi đổi vai trò ở danh sách.',
  'emailAuth.invite.space': 'Thêm vào không gian',
  'emailAuth.invite.spaceNone': 'Không thêm',
  'emailAuth.invite.spaceHint':
    'Người được mời vào danh sách thành viên của không gian, vai trò "Được xem".',
  'emailAuth.invite.spaceLoading': 'Đang tải danh sách không gian…',
  'emailAuth.invite.delivery': 'Cách gửi',
  'emailAuth.invite.deliveryEmail': 'Gửi email',
  'emailAuth.invite.deliveryEmailHint': 'StudyVault gửi thư mời có liên kết đặt mật khẩu.',
  'emailAuth.invite.deliveryEmailOff': 'Chưa dùng được: server chưa cấu hình SMTP.',
  'emailAuth.invite.deliveryLink': 'Lấy liên kết',
  'emailAuth.invite.deliveryLinkHint': 'Bạn tự gửi liên kết qua tin nhắn.',
  'emailAuth.invite.checking': 'Đang kiểm tra server gửi email…',
  'emailAuth.invite.submit': 'Gửi lời mời',
  'emailAuth.invite.exists': 'Email này đã có tài khoản.',
  'emailAuth.invite.resendExisting': 'Gửi lại liên kết mời (người này chưa kích hoạt)',
  'emailAuth.invite.sentTitle': 'Đã gửi lời mời',
  'emailAuth.invite.sentBody':
    'Đã gửi thư tới {email}. Liên kết dùng được một lần, trong 1 giờ; hết hạn thì lấy liên kết mới ở đây.',
  'emailAuth.invite.linkTitle': 'Liên kết đặt mật khẩu',
  'emailAuth.invite.linkBody': 'Gửi riêng liên kết này cho {email}.',
  'emailAuth.invite.linkLabel': 'Liên kết',
  'emailAuth.invite.linkWarning':
    'Ai có liên kết này đều đặt được mật khẩu cho tài khoản đó. Đừng gửi vào nhóm chung. Liên kết dùng một lần, hết hạn sau 1 giờ.',
  'emailAuth.invite.emailFailed':
    'Tài khoản đã tạo nhưng gửi thư không được ({reason}). Hãy tự gửi liên kết dưới đây.',
  'emailAuth.invite.newLink': 'Lấy liên kết mới',
  'emailAuth.invite.resendEmail': 'Gửi lại thư',
  'emailAuth.invite.resent': 'Đã gửi lại thư.',
  'emailAuth.invite.created': 'Đã tạo tài khoản cho {name}.',

  // Lỗi (api/errors.ts)
  'emailAuth.error.smtpNotConfigured': 'Server chưa cấu hình gửi email. Hãy dùng "Lấy liên kết".',
  'emailAuth.error.userNotFound': 'Không tìm thấy tài khoản.',
  'emailAuth.error.notPending':
    'Tài khoản này đã được dùng nên không gửi liên kết mời được. Muốn đổi mật khẩu cho người này thì dùng "Đặt lại mật khẩu" ở danh sách người dùng.',
  'emailAuth.error.invalidDelivery': 'Cách gửi không hợp lệ.',
  'emailAuth.error.otpExpired': 'Liên kết đã hết hạn hoặc đã được dùng.',
  'emailAuth.error.emailMismatch':
    'Liên kết không thuộc về email ghi trên nó nên đã bị từ chối, và bạn đã được đăng xuất. Đừng dùng liên kết do người khác gửi.',

  // /help#quen-mat-khau
  'emailAuth.help.title': 'Quên mật khẩu, đặt mật khẩu',
  'emailAuth.help.forgotOn':
    'Quên mật khẩu: bấm "Quên mật khẩu?" ở trang đăng nhập, nhập email, mở liên kết trong thư (dùng được một lần, trong 1 giờ) rồi đặt mật khẩu mới.',
  'emailAuth.help.forgotOff': 'Quên mật khẩu: liên hệ admin, admin đặt lại mật khẩu tạm cho bạn.',
  'emailAuth.help.invite':
    'Được mời qua email: mở liên kết trong thư (hoặc tin nhắn admin gửi), đặt mật khẩu ở trang Chào mừng. Liên kết hết hạn thì nhờ admin gửi lại.',
  'emailAuth.help.safety':
    'Liên kết trong thư như một chiếc chìa khoá: đừng chuyển tiếp cho người khác. StudyVault không bao giờ hỏi mật khẩu qua email.',
  'emailAuth.help.toForgot': 'Mở trang Quên mật khẩu',
} as const;
