// Chuỗi chung của app. Mỗi tính năng có file riêng trong src/i18n/vi/ để làm song song không đụng nhau.
export const common = {
  'app.name': 'StudyVault',
  'app.tagline': 'Quiz, bài học và tài liệu ôn thi ở một chỗ.',
  'nav.home': 'Trang chủ',
  'nav.login': 'Đăng nhập',
  'nav.skipToContent': 'Bỏ qua tới nội dung',
  'theme.menu': 'Giao diện: {current}',
  'theme.menuLabel': 'Chọn giao diện',
  'theme.light': 'Sáng',
  'theme.dark': 'Tối',
  'theme.system': 'Theo hệ thống',
  'home.title': 'Chào mừng tới StudyVault',
  'home.empty': 'Chưa có tài liệu công khai.',
  'home.notConfigured':
    'Chưa nối Supabase. Chép .env.example thành .env.local và điền URL cùng publishable key.',
  'login.title': 'Đăng nhập',
  'login.comingSoon': 'Đăng nhập sẽ có ở Phase 1.',
  'notFound.title': 'Không tìm thấy trang',
  'notFound.body': 'Đường dẫn này không tồn tại hoặc đã bị đổi.',
  'notFound.back': 'Về trang chủ',
} as const;
