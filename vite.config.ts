import { execSync } from 'node:child_process';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/*
  Tài nguyên phụ của pdf.js (src/components/pdf/pdfjs.ts): CMap (PDF tiếng Trung/Nhật/Hàn),
  font chuẩn (PDF không nhúng font), bản JS dự phòng của bộ giải mã ảnh JBIG2 / JPEG 2000 (thay
  cho WebAssembly để khỏi nới CSP). Phục vụ tại /pdfjs/<phiên bản>/… ở dev và chép vào dist khi
  build; đường dẫn có phiên bản nên cache dài được (public/_headers).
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

/*
  Module ảo 'virtual:sv-migrations' cho trang /admin/status (P6-23, D-47): tên các file migration
  mà bản build này đi kèm (chỉ tên, không chở SQL) để so với app_migrations trên server, cùng
  commit và giờ build. Migration nằm ở repo backend (submodule ../backend); build chỉ có repo
  frontend (Netlify, CI) thì không đọc được → migrations = null, trang chỉ hiện danh sách đã chạy.
  Đổi chỗ bằng biến môi trường SV_MIGRATIONS_DIR.
*/
const MIGRATIONS_MODULE = 'virtual:sv-migrations';

function svMigrations(): Plugin {
  const resolved = `\0${MIGRATIONS_MODULE}`;
  const dir =
    process.env.SV_MIGRATIONS_DIR ??
    fileURLToPath(new URL('../backend/supabase/migrations', import.meta.url));
  const commit = () => {
    const ref = process.env.COMMIT_REF;
    if (ref) return ref.slice(0, 7);
    try {
      return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim();
    } catch {
      return null;
    }
  };
  return {
    name: 'studyvault-migrations',
    resolveId: (id) => (id === MIGRATIONS_MODULE ? resolved : null),
    load(id) {
      if (id !== resolved) return null;
      const migrations = existsSync(dir)
        ? readdirSync(dir)
            .filter((f) => /^\d{3}_[a-z0-9_]+\.sql$/.test(f))
            .map((f) => f.slice(0, -4))
            .sort()
        : null;
      return [
        `export const migrations = ${JSON.stringify(migrations)};`,
        `export const build = ${JSON.stringify({ commit: commit(), builtAt: new Date().toISOString() })};`,
      ].join('\n');
    },
  };
}

/*
  PWA (P6-20, D-40): vite-plugin-pwa generateSW, registerType 'prompt', không chèn script đăng ký
  (src/components/PwaUpdater.tsx gọi virtual:pwa-register) nên CSP không đổi.
  Precache chỉ vỏ app: index.html, chunk vào + import tĩnh của nó, CSS, font, icon, cộng với chunk
  của trang quiz (QuizPage và mọi thứ nó tải, kể cả lazy: Markdown, KaTeX) để quiz đã mở làm được
  khi mất mạng. Không precache Mermaid, Shiki, pdf.js. Chunk khác (/assets/*, tên có hash) cache
  khi dùng (CacheFirst, có giới hạn). Không cache bất kỳ URL khác origin nào (stvapi, stvfiles,
  sandbox, Turnstile): dữ liệu người dùng offline chỉ nằm trong IndexedDB (src/lib/offline).
*/
const THEME_COLOR = '#2b55c6'; // --accent (xanh mực), src/index.css
const BACKGROUND_COLOR = '#f3f5f7'; // --bg sáng

/** Module không precache (và không đi tiếp vào các chunk chỉ chúng kéo theo). */
const NOT_PRECACHED =
  /node_modules\/(?:\.pnpm\/)?(?:mermaid|shiki|@shikijs|pdfjs-dist|cytoscape|dagre|d3|khroma)|src\/components\/markdown\/(?:highlighter|mermaid)\.ts|src\/components\/pdf\//;
const QUIZ_ENTRY = /src\/features\/quiz\/QuizPage\.tsx$/;

/** File JS / CSS trong dist được precache, tính lại mỗi lần build (generateBundle chạy trước SW). */
const precacheFiles = new Set<string>();

function pwaPrecacheSelection(): Plugin {
  return {
    name: 'studyvault-pwa-precache',
    apply: 'build',
    generateBundle(_options, bundle) {
      precacheFiles.clear();
      const chunks = Object.values(bundle).flatMap((c) => (c.type === 'chunk' ? [c] : []));
      const chunkOfModule = new Map<string, string>();
      for (const chunk of chunks) {
        for (const id of chunk.moduleIds) chunkOfModule.set(id, chunk.fileName);
      }
      const byFile = new Map(chunks.map((c) => [c.fileName, c]));
      const addChunk = (fileName: string) => {
        if (precacheFiles.has(fileName)) return false;
        precacheFiles.add(fileName);
        const meta = (byFile.get(fileName) as { viteMetadata?: { importedCss?: Set<string> } })
          ?.viteMetadata;
        for (const css of meta?.importedCss ?? []) precacheFiles.add(css);
        return true;
      };
      // Vỏ app: chunk vào và mọi import tĩnh của nó (chunk lazy của các trang khác thì không).
      const visitStatic = (fileName: string) => {
        if (!addChunk(fileName)) return;
        for (const dep of byFile.get(fileName)?.imports ?? []) visitStatic(dep);
      };
      for (const chunk of chunks) if (chunk.isEntry) visitStatic(chunk.fileName);
      // Chunk đăng ký SW (PwaUpdater import lười workbox-window): mở offline vẫn có thẻ "Có bản mới".
      for (const chunk of chunks) {
        if (chunk.moduleIds.some((id) => /workbox-window|pwa-register/.test(id))) {
          visitStatic(chunk.fileName);
        }
      }
      // Trang quiz: đi theo đồ thị module (tĩnh + lazy) từ QuizPage, dừng ở NOT_PRECACHED.
      // Id module của Rollup dùng '/' cả trên Windows.
      const quizEntry = [...chunkOfModule.keys()].find((id) => QUIZ_ENTRY.test(id));
      if (!quizEntry) this.error('Không tìm thấy module QuizPage để precache');
      const seen = new Set<string>();
      const stack = [quizEntry];
      while (stack.length > 0) {
        const id = stack.pop()!;
        if (seen.has(id) || NOT_PRECACHED.test(id)) continue;
        seen.add(id);
        const file = chunkOfModule.get(id);
        if (file) visitStatic(file);
        // Chỉ đi tiếp qua code của app: thư viện (vd. barrel lucide-react) tham chiếu cả nghìn
        // module mà bản build đã bỏ; chunk của thư viện đã vào theo import tĩnh của chunk ở trên.
        const info = id.includes('/node_modules/') ? null : this.getModuleInfo(id);
        if (info) stack.push(...info.importedIds, ...info.dynamicallyImportedIds);
      }
    },
  };
}

/** Thẻ head cho iOS (không đọc manifest để lấy icon) và màu thanh trạng thái. */
function pwaHeadTags(): Plugin {
  return {
    name: 'studyvault-pwa-head',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { name: 'theme-color', content: THEME_COLOR }, injectTo: 'head' },
      {
        tag: 'link',
        attrs: { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
        injectTo: 'head',
      },
      {
        tag: 'meta',
        attrs: { name: 'apple-mobile-web-app-title', content: 'StudyVault' },
        injectTo: 'head',
      },
    ],
  };
}

function pwa() {
  return VitePWA({
    registerType: 'prompt',
    injectRegister: null,
    // Icon trong manifest đã nằm trong globPatterns: không thêm lần nữa (precache trùng URL).
    includeManifestIcons: false,
    manifest: {
      id: '/',
      name: 'StudyVault',
      short_name: 'StudyVault',
      description: 'StudyVault: quiz, bài học và tài liệu ôn thi.',
      lang: 'vi',
      dir: 'ltr',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: THEME_COLOR,
      background_color: BACKGROUND_COLOR,
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        {
          src: '/icons/icon-maskable-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    workbox: {
      globPatterns: [
        'index.html',
        'theme-init.js',
        'favicon.svg',
        'icons/icon-*.png',
        'icons/apple-touch-icon.png',
        'assets/*.{js,css,woff2}',
      ],
      // JS / CSS: chỉ những file pwaPrecacheSelection chọn. Font, icon, index.html: giữ hết.
      manifestTransforms: [
        async (entries) => ({
          manifest: entries.filter(
            (e) => !/^assets\/.*\.(?:js|css)$/.test(e.url) || precacheFiles.has(e.url),
          ),
          warnings: [],
        }),
      ],
      maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      navigateFallback: '/index.html',
      // Ảnh hướng dẫn và mọi đường dẫn có đuôi file (/sw.js, /pdfjs/…, /icons/…) đi thẳng mạng.
      navigateFallbackDenylist: [/^\/help\/.*\.webp$/, /\/[^/]+\.[a-z0-9]+$/i],
      runtimeCaching: [
        {
          urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
          handler: 'CacheFirst',
          options: {
            cacheName: 'sv-assets',
            expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 60 },
            cacheableResponse: { statuses: [200] },
            plugins: [
              {
                // Chunk cũ đã bị xoá sau deploy: máy chủ trả index.html (200, text/html). Đừng
                // cache nó thành file JS.
                cacheWillUpdate: async ({ response }) =>
                  /text\/html/i.test(response.headers.get('content-type') ?? '') ? null : response,
              },
            ],
          },
        },
      ],
    },
    devOptions: { enabled: false },
  });
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    pdfjsAssets(),
    svMigrations(),
    pwaPrecacheSelection(),
    pwaHeadTags(),
    pwa(),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
});
