// Quét bundle (mặc định dist/) tìm khoá bí mật Supabase thật:
//   - secret key mới: sb_secret_ + chuỗi khoá
//   - JWT kiểu cũ có role = service_role
// Chỉ grep chữ "service_role" / "sb_secret_" thì luôn khớp, vì supabase-js có sẵn đoạn
// code kiểm tra tiền tố đó, nên phải tìm theo hình dạng khoá.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'dist';
const SECRET_KEY = /sb_secret_[A-Za-z0-9_-]{16,}/g;
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}/g;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(js|mjs|html|css|json|map|txt)$/.test(name)) yield path;
  }
}

function jwtRole(payload) {
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role;
  } catch {
    return undefined;
  }
}

const findings = [];
for (const file of files(root)) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(SECRET_KEY))
    findings.push(`${file}: secret key ${m[0].slice(0, 14)}…`);
  for (const m of text.matchAll(JWT)) {
    if (jwtRole(m[1]) === 'service_role') findings.push(`${file}: JWT service_role`);
  }
}

if (findings.length > 0) {
  console.error('Tìm thấy khoá bí mật trong bundle:\n' + findings.join('\n'));
  process.exit(1);
}
console.log(`Không có khoá bí mật trong ${root}/`);
