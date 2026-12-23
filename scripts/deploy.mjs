// Dựng và đưa frontend lên Cloudflare (Worker studyvault-web, D-64).
//   npm run deploy                 dựng, kiểm khoá bí mật, deploy
//   npm run deploy -- --dry-run    dựng và kiểm, không đưa lên
// Biến production nằm trong .env.deploy.local (không commit; tên biến: .env.example).
// Cần đăng nhập một lần: cd worker && npx cf auth login
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const worker = fileURLToPath(new URL('../worker', import.meta.url));
const args = process.argv.slice(2);
const MODE = 'deploy';
const REQUIRED = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'VITE_TURNSTILE_SITE_KEY',
  'VITE_SANDBOX_ORIGIN',
  'VITE_EMAIL_AUTH_ENABLED',
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function run(command, cwd, env) {
  // shell: true để chạy được npm / npx trên Windows; lệnh là hằng, đối số chỉ từ người gõ lệnh.
  execFileSync(command, { cwd, env: { ...process.env, ...env }, stdio: 'inherit', shell: true });
}

if (!existsSync(`${root}.env.deploy.local`)) fail('Thiếu .env.deploy.local (xem .env.example).');
const env = loadEnv(MODE, root, 'VITE_');
const missing = REQUIRED.filter((name) => !env[name]);
if (missing.length > 0) fail(`Thiếu biến trong .env.deploy.local: ${missing.join(', ')}`);

const dirty = execFileSync('git', ['status', '--porcelain'], {
  cwd: root,
  encoding: 'utf8',
}).trim();
if (dirty && !args.includes('--dry-run')) {
  fail(`Còn thay đổi chưa commit, bản deploy sẽ không khớp commit nào:\n${dirty}`);
}

run('npx tsc -b', root);
run(`npx vite build --mode ${MODE}`, root);
run('node scripts/check-secrets.mjs', root);
if (!existsSync(`${worker}/node_modules`)) run('npm ci', worker);
run(['npx cf deploy', ...args].join(' '), worker, env);
