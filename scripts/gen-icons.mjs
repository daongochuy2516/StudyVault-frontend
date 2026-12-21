// Sinh bộ icon PWA (P6-20) từ public/icons/icon.svg bằng Chromium của Playwright (đã có trong
// devDependencies, khỏi thêm thư viện ảnh). PNG sinh ra được commit; chạy lại khi đổi icon.svg:
//   node scripts/gen-icons.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const source = readFileSync(join(dir, 'icon.svg'), 'utf8');
// Bản tràn viền (bỏ bo góc): iOS và launcher Android tự cắt theo hình của chúng. Nét chữ của
// icon.svg nằm trong 40% giữa, đã lọt vùng an toàn của maskable (hình tròn 80%).
const fullBleed = source.replace(/ rx="[^"]*"/, '');

const OUTPUTS = [
  { file: 'icon-192.png', size: 192, svg: source, transparent: true },
  { file: 'icon-512.png', size: 512, svg: source, transparent: true },
  { file: 'icon-maskable-512.png', size: 512, svg: fullBleed, transparent: false },
  { file: 'apple-touch-icon.png', size: 180, svg: fullBleed, transparent: false },
];

const browser = await chromium.launch();
try {
  for (const out of OUTPUTS) {
    const page = await browser.newPage({ viewport: { width: out.size, height: out.size } });
    const src = `data:image/svg+xml;base64,${Buffer.from(out.svg).toString('base64')}`;
    await page.setContent(
      `<html><body style="margin:0;background:transparent"><img src="${src}" width="${out.size}" height="${out.size}" style="display:block"></body></html>`,
    );
    await page.locator('img').evaluate((img) => img.decode());
    await page.screenshot({ path: join(dir, out.file), omitBackground: out.transparent });
    await page.close();
    console.log(`public/icons/${out.file} (${out.size}px)`);
  }
} finally {
  await browser.close();
}
