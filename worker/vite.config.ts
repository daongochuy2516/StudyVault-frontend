import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// File tĩnh = bản build của app (../dist, do `npm run deploy` dựng trước), chép nguyên không đóng gói lại.
export default defineConfig({ publicDir: '../dist', plugins: [cloudflare()] });
