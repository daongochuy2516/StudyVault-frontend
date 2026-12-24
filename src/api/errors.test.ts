import { describe, expect, it } from 'vitest';
import { ApiError, errorKey, errorMessage, fromAuth, fromPostgrest } from './errors';

describe('fromPostgrest', () => {
  it('P0001 với mã ngắn → mã đó', () => {
    const e = fromPostgrest({ code: 'P0001', message: 'last_admin' }, 400);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.code).toBe('last_admin');
    expect(e.status).toBe(400);
    expect(errorKey(e)).toBe('error.lastAdmin');
    expect(e.detail).toBeUndefined();
  });

  it('giữ chi tiết của mã (number_conflict → phần#số)', () => {
    const e = fromPostgrest({ code: 'P0001', message: 'number_conflict', details: 'p1#12' });
    expect(e.code).toBe('number_conflict');
    expect(e.detail).toBe('p1#12');
  });

  it('P0002 not_found (publish_space, save_link_item) → not_found', () => {
    const e = fromPostgrest({ code: 'P0002', message: 'not_found' });
    expect(e.code).toBe('not_found');
    expect(errorMessage(e)).toBe('Không tìm thấy.');
  });

  it('P0001 / P0002 với câu dài không phải mã → unknown', () => {
    expect(fromPostgrest({ code: 'P0001', message: 'Something broke here' }).code).toBe('unknown');
    expect(fromPostgrest({ code: 'P0002', message: 'query returned no rows' }).code).toBe(
      'unknown',
    );
  });

  it('22P02 uuid sai cú pháp → not_found', () => {
    const e = fromPostgrest({
      code: '22P02',
      message: 'invalid input syntax for type uuid: "not-a-uuid"',
    });
    expect(e.code).toBe('not_found');
    expect(errorKey(e)).toBe('error.notFound');
  });

  it('22P02 không liên quan uuid → invalid_input', () => {
    const e = fromPostgrest({
      code: '22P02',
      message: 'invalid input syntax for type integer: "x"',
    });
    expect(e.code).toBe('invalid_input');
  });

  it('22023 invalid_ids (reorder_items / reorder_spaces) → thông báo danh sách đã đổi', () => {
    const e = fromPostgrest({ code: '22023', message: 'invalid_ids' });
    expect(e.code).toBe('invalid_ids');
    expect(errorKey(e)).toBe('error.listChanged');
    expect(errorMessage(e)).toBe('Danh sách đã thay đổi ở nơi khác. Tải lại rồi thử lại.');
  });

  it('các mã Postgres khác', () => {
    expect(fromPostgrest({ code: '42501', message: 'permission denied' }).code).toBe('forbidden');
    expect(fromPostgrest({ code: 'PGRST301', message: 'jwt expired' }).code).toBe('unauthorized');
    expect(fromPostgrest({ code: '23505', message: 'duplicate key', details: 'slug' }).code).toBe(
      'slug_taken',
    );
    expect(fromPostgrest({ code: '23514', message: 'spaces_slug_check' }).code).toBe(
      'slug_invalid',
    );
    expect(fromPostgrest({ code: 'PGRST116', message: 'no rows' }).code).toBe('not_found');
    expect(fromPostgrest({ message: 'TypeError: Failed to fetch' }).code).toBe('network');
  });
});

describe('errorKey', () => {
  it('lỗi lạ hoặc mã chưa biết → error.unknown', () => {
    expect(errorKey(new Error('x'))).toBe('error.unknown');
    expect(errorKey(new ApiError('something_new'))).toBe('error.unknown');
  });
});

describe('fromAuth', () => {
  it('lỗi database lúc đăng ký → invite_invalid', () => {
    expect(
      fromAuth({ status: 500, message: 'Database error saving new user' }, 'signup').code,
    ).toBe('invite_invalid');
  });

  it('sai mật khẩu → invalid_credentials', () => {
    expect(fromAuth({ message: 'Invalid login credentials', status: 400 }).code).toBe(
      'invalid_credentials',
    );
  });

  it('chưa xác nhận email → thông báo riêng, không rơi về lỗi chung', () => {
    const e = fromAuth({
      code: 'email_not_confirmed',
      message: 'Email not confirmed',
      status: 400,
    });
    expect(errorKey(e)).toBe('error.emailNotConfirmed');
  });
});

describe('mã lỗi 009 (bài học, file, asset)', () => {
  it('detail có thông báo riêng thì dùng, không thì về thông báo của mã', () => {
    const a = fromPostgrest({ code: 'P0001', message: 'invalid_asset', details: 'size_bytes' });
    expect(errorKey(a)).toBe('error.invalidAsset.size');
    const b = fromPostgrest({ code: 'P0001', message: 'invalid_asset', details: 'sha256' });
    expect(errorKey(b)).toBe('error.invalidAsset');
  });

  it('22023 invalid_input giữ detail', () => {
    const e = fromPostgrest({ code: '22023', message: 'invalid_input', details: 'summary' });
    expect(e.detail).toBe('summary');
    expect(errorKey(e)).toBe('error.invalidInput.summary');
    expect(errorKey(fromPostgrest({ code: '22023', message: 'invalid_input', details: 'x' }))).toBe(
      'error.invalidInput',
    );
  });

  it.each([
    ['edit_conflict', 'error.editConflict'],
    ['asset_name_taken', 'error.assetNameTaken'],
    ['asset_path_taken', 'error.assetPathTaken'],
    ['asset_immutable', 'error.assetImmutable'],
    ['item_type_mismatch', 'error.itemTypeMismatch'],
    ['invalid_file', 'error.invalidFile'],
    ['invalid_lesson', 'error.invalidLesson'],
  ] as const)('%s → %s', (code, key) => {
    expect(errorKey(fromPostgrest({ code: 'P0001', message: code }))).toBe(key);
  });
});
