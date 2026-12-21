/**
 * Cờ build-time của nhóm tính năng email (P6-06, D-48): link "Quên mật khẩu", trang
 * /forgot-password, mời qua email ở trang Người dùng, màn "kiểm tra hộp thư" khi đăng ký.
 * Tắt cho tới khi chủ dự án cấu hình SMTP cho GoTrue (checklist trong deployment-and-ops).
 * Đọc mỗi lần gọi (không đóng băng lúc nạp module) để test bật / tắt được bằng vi.stubEnv.
 */
export function isEmailAuthEnabled(): boolean {
  const raw: unknown = import.meta.env.VITE_EMAIL_AUTH_ENABLED;
  return typeof raw === 'string' && ['true', '1', 'yes', 'on'].includes(raw.trim().toLowerCase());
}
