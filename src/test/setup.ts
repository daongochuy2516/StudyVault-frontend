import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom báo navigator.language = en-US: chốt tiếng Việt để gợi ý ngôn ngữ lần đầu (W15) không đổi chuỗi trong test.
// Test chạy môi trường node (không có localStorage) thì bỏ qua.
if (typeof localStorage !== 'undefined') localStorage.setItem('sv.lang', 'vi');

afterEach(() => {
  cleanup();
});
