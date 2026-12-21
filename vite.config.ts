import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/*
  Tài nguyên phụ của pdf.js (src/components/pdf/pdfjs.ts): CMap (PDF tiếng Trung/Nhật/Hàn),
  font chuẩn (PDF không nhúng font), bản JS dự phòng của bộ giải mã ảnh JBIG2 / JPEG 2000 (thay
  cho WebAssembly để khỏi nới CSP). Phục vụ tại /pdfjs/<phiên bản>/… ở dev và chép vào dist khi
  build; đường dẫn có phiên bản nên cache dài được (netlify.toml).
*/
const PDFJS_DIRS: Record<string, (file: string) => boolean> = {
  cmaps: (f) => f.endsWith('.bcmap'),
  standard_fonts: (f) => /\.(pfb|ttf)$/.test(f),
  wasm: (f) => f.endsWith('_nowasm_fallback.js'),
};

const MIME: Record<string, string> = {
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.js': 'text/javascript',
};

function pdfjsAssets(): Plugin {
  const require = createRequire(import.meta.url);
  const root = dirname(require.resolve('pdfjs-dist/package.json'));
  const version = (
    JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }
  ).version;
  const prefix = `/pdfjs/${version}/`;
  const files = () =>
    Object.entries(PDFJS_DIRS).flatMap(([dir, keep]) =>
      readdirSync(join(root, dir))
        .filter(keep)
        .map((name) => ({ url: `${dir}/${name}`, path: join(root, dir, name) })),
    );

  return {
    name: 'studyvault-pdfjs-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0] ?? '';
        if (!url.startsWith(prefix)) return next();
        const [dir, name, ...rest] = url.slice(prefix.length).split('/');
        const keep = dir ? PDFJS_DIRS[dir] : undefined;
        if (!keep || !name || rest.length > 0 || !keep(name) || name.includes('..')) return next();
        const path = join(root, dir ?? '', name);
        try {
          statSync(path);
        } catch {
          return next();
        }
        res.setHeader('Content-Type', MIME[extname(name)] ?? 'application/octet-stream');
        createReadStream(path).pipe(res);
      });
    },
    generateBundle() {
      for (const file of files()) {
        this.emitFile({
          type: 'asset',
          fileName: `pdfjs/${version}/${file.url}`,
          source: readFileSync(file.path),
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsAssets()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'workers/sandbox/src/**/*.test.ts'],
    css: false,
  },
});
