import type { Page } from '@playwright/test';

/**
 * Khách chỉ mở được 10 phiên thi mỗi mạng trong 24 giờ (023, guest_net_24h). Trình duyệt e2e gọi
 * API qua proxy nội bộ nên mọi khách rơi vào chung thùng 'noip' (và stack thử dùng chung giữ bộ
 * đếm giữa các lần chạy). Test thi của khách giả một mạng riêng: x-forwarded-for là một /48 ngẫu
 * nhiên trong 2001:db8::/32 (dải tài liệu); server lấy chặng công khai phải nhất của header này.
 */
export async function fakeGuestNetwork(page: Page): Promise<void> {
  const group = () => Math.floor(Math.random() * 0x10000).toString(16);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `2001:db8:${group()}:${group()}::1` });
}
