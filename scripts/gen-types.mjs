// Sinh src/lib/database.types.ts từ project Supabase cloud.
// Cần SUPABASE_PROJECT_ID và SUPABASE_ACCESS_TOKEN (trong môi trường hoặc .env.local).
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const projectId = process.env.SUPABASE_PROJECT_ID;
if (!projectId) {
  console.error('Thiếu SUPABASE_PROJECT_ID (Project ref). Đặt trong .env.local.');
  process.exit(1);
}
if (!process.env.SUPABASE_ACCESS_TOKEN) {
  console.error('Thiếu SUPABASE_ACCESS_TOKEN (Account → Access Tokens). Đặt trong .env.local.');
  process.exit(1);
}

const result = spawnSync(
  'npx',
  ['supabase', 'gen', 'types', 'typescript', '--project-id', projectId, '--schema', 'public'],
  { encoding: 'utf8', shell: process.platform === 'win32', env: process.env },
);

if (result.status !== 0) {
  console.error(result.stderr || result.error?.message || 'gen types thất bại');
  process.exit(result.status ?? 1);
}

const header = '// Sinh tự động bằng `npm run gen:types`. Không sửa tay.\n';
writeFileSync('src/lib/database.types.ts', header + result.stdout);
console.log('Đã ghi src/lib/database.types.ts');
