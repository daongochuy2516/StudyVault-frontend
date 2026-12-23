// Worker studyvault-web (D-64): phục vụ frontend thay Netlify. Đừng chạy `cf deploy` trực tiếp ở
// đây: dùng `npm run deploy` ở thư mục frontend (dựng ../dist đúng biến môi trường trước).
// Header bảo mật và cache: ../public/_headers.
import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'studyvault-web',
    entrypoint: './src/index.ts',
    compatibilityDate: '2026-12-01',
    workersDev: false,
    domains: ['studyvault.daongochuy.qzz.io'],
    observability: { enabled: true, redactQueryString: true },
    assets: {
      // 'none': /index.html và /email-templates/*.html trả thẳng, không chuyển hướng bỏ đuôi .html.
      htmlHandling: 'none',
      // Không có file khớp thì chạy src/index.ts: đường dẫn trang trả index.html, file băm bị thiếu
      // trả 404. Đừng đổi về 'single-page-application': khi có runWorkerFirst nó trả index.html cho
      // cả /assets/* bị thiếu, kèm cache một năm (trang trắng ngay sau khi deploy).
      notFoundHandling: 'none',
      // /s/* chạy mã trước (thẻ OG, D-41). File tĩnh có thật miễn phí, không tính vào hạn mức.
      runWorkerFirst: ['/s/*'],
    },
    env: {
      ASSETS: bindings.assets(),
      // Công khai (cùng giá trị nằm trong bundle), scripts/deploy.mjs truyền vào.
      SUPABASE_URL: bindings.text(process.env.VITE_SUPABASE_URL ?? ''),
      SUPABASE_PUBLISHABLE_KEY: bindings.text(process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''),
    },
  },
});
