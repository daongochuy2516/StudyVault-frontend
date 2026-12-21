import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // Bản build có service worker (PWA, D-40). Khi SW điều khiển trang, page.route có thể không thấy
    // request (ví dụ R2 giả trong lessons.spec). Chặn SW mặc định; pwa.spec.ts tự bật lại.
    serviceWorkers: 'block',
    // Chromium mặc định en-US sẽ gợi ý giao diện tiếng Anh (W15); test viết theo chuỗi tiếng Việt.
    locale: 'vi-VN',
  },
  projects: [
    {
      name: 'mobile',
      use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  // Chạy trên bản build thật, giống cái Netlify phục vụ.
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
