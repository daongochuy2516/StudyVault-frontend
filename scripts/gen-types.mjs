// Sinh src/lib/database.types.ts từ Supabase self-host (D-24).
// SSH vào VPS rồi gọi trình sinh kiểu của container postgres-meta, nên máy dev không cần Docker.
// Cần SUPABASE_SSH (ví dụ ubuntu@1.2.3.4) trong môi trường hoặc .env.local, SSH bằng khoá
// (SUPABASE_SSH_KEY nếu khoá không nằm ở ~/.ssh).
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const host = process.env.SUPABASE_SSH;
if (!host) {
  console.error('Thiếu SUPABASE_SSH (ví dụ ubuntu@<ip VPS>). Đặt trong .env.local.');
  process.exit(1);
}
const container = process.env.SUPABASE_META_CONTAINER || 'supabase-meta';
if (!/^[\w.-]+$/.test(container)) {
  console.error('SUPABASE_META_CONTAINER không hợp lệ.');
  process.exit(1);
}

// Chạy bên trong container (image node): gọi API của postgres-meta, in kiểu ra stdout.
// Không dùng dấu nháy đơn vì cả đoạn được bọc trong nháy đơn ở shell của VPS.
const script = [
  'fetch("http://localhost:8080/generators/typescript?included_schemas=public")',
  '.then(async (r) => { const body = await r.text();',
  'if (!r.ok) { console.error(r.status + " " + body); process.exit(1); }',
  'process.stdout.write(body); })',
  '.catch((e) => { console.error(e.message); process.exit(1); })',
].join(' ');

// Khoá SSH không nằm ở ~/.ssh thì chỉ đường bằng SUPABASE_SSH_KEY.
const keyArgs = process.env.SUPABASE_SSH_KEY ? ['-i', process.env.SUPABASE_SSH_KEY] : [];
const sshArgs = [...keyArgs, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', host];
const result = spawnSync('ssh', [...sshArgs, `docker exec ${container} node -e '${script}'`], {
  encoding: 'utf8',
  stdio: ['inherit', 'pipe', 'inherit'],
  maxBuffer: 64 * 1024 * 1024,
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
if (result.status !== 0 || !result.stdout.includes('export type')) {
  console.error('gen types thất bại' + (result.stdout ? `: ${result.stdout.slice(0, 500)}` : ''));
  process.exit(result.status || 1);
}

const header = '// Sinh tự động bằng `npm run gen:types`. Không sửa tay.\n';
writeFileSync('src/lib/database.types.ts', header + result.stdout);
console.log('Đã ghi src/lib/database.types.ts');
