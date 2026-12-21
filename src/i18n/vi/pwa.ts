// Chuỗi của PWA và bản lưu offline (P6-20, D-40): thẻ "Có bản mới", dải báo đang dùng bản lưu ở
// trang quiz, mục /help#cai-len-man-hinh-chinh.
export const pwa = {
  'pwa.update.title': 'Có bản mới',
  'pwa.update.body': 'StudyVault vừa được cập nhật. Tải lại để dùng bản mới.',
  'pwa.update.reload': 'Tải lại',
  'pwa.update.later': 'Để sau',

  'pwa.offline.banner':
    'Đang dùng bản đã lưu lúc {time} ngày {date} vì không kết nối được máy chủ. Có mạng lại thì trang tự lấy bản mới.',
  'pwa.offline.spaceNote':
    'Không kết nối được máy chủ: chỉ mở được các quiz bạn đã mở trên máy này. Có mạng lại thì trang hiện đủ nội dung.',
  'pwa.offline.savedAt': 'Lưu lúc {time} ngày {date}',
  'pwa.library.open': 'Đang offline · {n} quiz đã lưu',
  'pwa.library.title': 'Quiz đã lưu trên máy này',
  'pwa.library.body':
    'Đang mất mạng: các quiz dưới đây vẫn làm được. Có mạng lại thì mọi trang dùng bình thường.',

  'help.pwa.title': 'Cài lên màn hình chính',
  'help.pwa.intro':
    'StudyVault cài được như một ứng dụng: có biểu tượng riêng, mở toàn màn hình, không có thanh địa chỉ.',
  'help.pwa.android':
    'Android (Chrome): mở trang, bấm menu ⋮ rồi chọn "Thêm vào màn hình chính" hoặc "Cài đặt ứng dụng".',
  'help.pwa.ios':
    'iPhone, iPad (Safari): bấm nút Chia sẻ rồi chọn "Thêm vào MH chính". Trình duyệt khác trên iOS có thể không có mục này.',
  'help.pwa.desktop':
    'Máy tính (Chrome, Edge): bấm biểu tượng cài đặt ở cuối thanh địa chỉ, hoặc menu → "Cài đặt StudyVault".',
  'help.pwa.offlineTitle': 'Làm quiz khi mất mạng',
  'help.pwa.offline':
    'Quiz bạn đã mở khi có mạng được lưu trên máy này. Mất mạng thì bấm nút "Đang offline · … quiz đã lưu" ở góc dưới (hoặc mở lại link quiz, hay trang không gian của nó) để làm tiếp; trang quiz báo "Đang dùng bản đã lưu lúc …".',
  'help.pwa.limits':
    'Mỗi người lưu tối đa 20 quiz dùng gần nhất, mỗi bản giữ 30 ngày. Bài học, PDF, trang HTML và trang chủ vẫn cần mạng.',
  'help.pwa.identity':
    'Bản lưu tách theo người: tài khoản khác hoặc khách dùng chung máy không thấy bản của bạn. Đăng xuất là xoá bản lưu của bạn trên máy đó.',
  'help.pwa.stale':
    'Khi mất mạng, trang không biết bạn còn quyền xem hay không: bản lưu dùng được tới lần mở tiếp theo có mạng. Lúc đó nếu không gian đã đổi mật khẩu hoặc bạn không còn được xem, bản lưu bị xoá.',
  'help.pwa.progress':
    'Trang quiz mở bằng tài khoản trước khi mất mạng: lượt làm được giữ trên máy và gửi lên khi có mạng lại. Mở lại trang trong lúc mất mạng thì kết quả chỉ lưu trên máy như của khách.',
  'help.pwa.update':
    'Có bản mới của trang, góc dưới hiện thẻ "Có bản mới · Tải lại". Đang làm bài thì thẻ chờ bạn làm xong mới hiện.',
} as const;
