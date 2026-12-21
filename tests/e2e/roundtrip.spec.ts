import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parseQuizInput } from '../../src/formats';
import { purgeItem } from './support/trash';

// DoD Phase 2: data.js cũ → import_quiz → export_quiz → đọc lại: nội dung giống hệt; nhập lại
// bản xuất rồi xuất lần nữa cho đúng bản cũ. Chạy thẳng vào API của Supabase local (có seed).
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const API = process.env.VITE_SUPABASE_URL ?? 'http://localhost:54321';
// Mặc định: khoá publishable mặc định của Supabase CLI (local, không bí mật).
const KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const DRAFT_SPACE = 'b0000000-0000-4000-8000-000000000005';

test('trietgk1: data.js → import_quiz → export_quiz → nhập lại, không mất gì', async ({
  request,
}) => {
  test.skip(test.info().project.name === 'mobile', 'Chỉ gọi API, một project là đủ');
  test.setTimeout(120_000);
  const login = await request.post(`${API}/auth/v1/token?grant_type=password`, {
    headers: { apikey: KEY },
    data: { email: 'admin@studyvault.test', password: 'Matkhau123!' },
  });
  expect(login.ok()).toBeTruthy();
  const { access_token: token } = (await login.json()) as { access_token: string };
  const headers = { apikey: KEY, Authorization: `Bearer ${token}` };
  const rpc = async (fn: string, data: unknown) => {
    const res = await request.post(`${API}/rest/v1/rpc/${fn}`, { headers, data });
    expect(res.ok(), `${fn}: ${await res.text()}`).toBeTruthy();
    return (await res.json()) as unknown;
  };

  const legacy = parseQuizInput(readFileSync('tests/fixtures/trietgk1-data.js', 'utf8'));
  expect(legacy.errors).toEqual([]);
  const payload = legacy.data!;
  expect(payload.sections.flatMap((s) => s.questions)).toHaveLength(1149);

  const created = await request.post(`${API}/rest/v1/items`, {
    headers: { ...headers, Prefer: 'return=representation' },
    data: {
      space_id: DRAFT_SPACE,
      type: 'quiz',
      slug: `round-trip-${Date.now()}`,
      title: 'Round trip',
      status: 'draft',
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const [{ id }] = (await created.json()) as { id: string }[];

  try {
    expect(
      await rpc('import_quiz', { p_item_id: id, p_payload: payload, p_mode: 'replace_all' }),
    ).toMatchObject({
      inserted: 1149,
      sections_created: 3,
    });
    const exported = await rpc('export_quiz', { p_item_id: id });
    const again = parseQuizInput(JSON.stringify(exported));
    expect(again.errors).toEqual([]);
    // data.js không có tiêu đề; bản xuất lấy tiêu đề của mục.
    expect(again.data!.title).toBe('Round trip');
    expect(again.data!.language).toBe(payload.language);
    expect(again.data!.sections).toEqual(payload.sections);

    await rpc('import_quiz', { p_item_id: id, p_payload: again.data, p_mode: 'replace_all' });
    expect(await rpc('export_quiz', { p_item_id: id })).toEqual(exported);
  } finally {
    // 022_lockdown: client không xoá thẳng bảng items; vào thùng rác rồi xoá vĩnh viễn.
    await purgeItem({ api: API, key: KEY, bearer: token }, id);
  }
});
