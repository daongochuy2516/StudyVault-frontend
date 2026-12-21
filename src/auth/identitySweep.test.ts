import { describe, expect, it } from 'vitest';
import { DRAFT_KEY_PREFIX } from '../features/admin/import/draft';
import { LESSON_DRAFT_PREFIX } from '../features/admin/lesson/lessonDraft';
import { createMemoryStorage, GUEST_OWNER, SESSION_KEY_PREFIX } from '../features/quiz/engine';
import {
  DEVICE_IDENTITY_KEY,
  DRAFT_PREFIXES,
  GUEST,
  QUIZ_SESSION_PREFIX,
  sweepLocalIdentityData,
} from './identitySweep';

const session = (owner?: string) =>
  JSON.stringify({ version: 2, savedAt: 1, ...(owner ? { owner } : {}), session: {} });

describe('sweepLocalIdentityData', () => {
  it('khoá viết cứng khớp hằng số của từng tính năng', () => {
    expect(QUIZ_SESSION_PREFIX).toBe(SESSION_KEY_PREFIX);
    expect(GUEST).toBe(GUEST_OWNER);
    expect(DRAFT_PREFIXES).toEqual([DRAFT_KEY_PREFIX, LESSON_DRAFT_PREFIX]);
  });

  it('xoá phiên quiz dở của tài khoản khác, giữ của mình, của khách và bản cũ (khách)', () => {
    const s = createMemoryStorage({
      'sv:quiz:a': session('user-a'),
      'sv:quiz:b': session('user-b'),
      'sv:quiz:g': session(GUEST),
      'sv:quiz:old': session(),
      'sv:quiz:broken': '{not json',
      'sv:recent:v1:user-a': '[]',
    });
    expect(sweepLocalIdentityData('user-b', s)).toBe(1);
    expect(s.getItem('sv:quiz:a')).toBeNull();
    expect(s.getItem('sv:quiz:b')).not.toBeNull();
    expect(s.getItem('sv:quiz:g')).not.toBeNull();
    expect(s.getItem('sv:quiz:old')).not.toBeNull();
    expect(s.getItem('sv:quiz:broken')).not.toBeNull();
    expect(s.getItem('sv:recent:v1:user-a')).not.toBeNull();
  });

  it('nháp soạn: xoá khi danh tính đổi từ một uid sang danh tính khác; giữ khi tải lại trang', () => {
    const s = createMemoryStorage({
      [DEVICE_IDENTITY_KEY]: 'editor-a',
      'sv:import:v1:new': '{"paste":"đề riêng tư"}',
      'sv:lesson-draft:v1:item-1': '{}',
    });
    sweepLocalIdentityData('editor-a', s);
    expect(s.getItem('sv:import:v1:new')).not.toBeNull();
    // Đăng xuất (hoặc phiên bị gỡ lúc khởi động): danh tính thành khách.
    sweepLocalIdentityData(GUEST, s);
    expect(s.getItem('sv:import:v1:new')).toBeNull();
    expect(s.getItem('sv:lesson-draft:v1:item-1')).toBeNull();
    expect(s.getItem(DEVICE_IDENTITY_KEY)).toBe(GUEST);
  });

  it('lần đầu (chưa có dấu danh tính) hoặc đi từ khách: không xoá nháp', () => {
    const s = createMemoryStorage({ 'sv:import:v1:new': '{}' });
    sweepLocalIdentityData('editor-a', s);
    expect(s.getItem('sv:import:v1:new')).not.toBeNull();
    s.setItem(DEVICE_IDENTITY_KEY, GUEST);
    sweepLocalIdentityData('editor-a', s);
    expect(s.getItem('sv:import:v1:new')).not.toBeNull();
  });

  it('storage null hoặc ném lỗi: không ném', () => {
    expect(sweepLocalIdentityData('x', null)).toBe(0);
    const broken = {
      length: 1,
      key: () => {
        throw new Error('blocked');
      },
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(sweepLocalIdentityData('x', broken)).toBe(0);
  });
});
