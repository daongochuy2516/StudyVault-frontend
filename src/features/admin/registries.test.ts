import { describe, expect, it } from 'vitest';
import { vi as dict } from '../../i18n/vi';
import { HELP_SECTIONS, visibleSections } from '../help/sections';
import { ADMIN_NAV, NAV_GROUPS, currentEntry, groupNav, visibleNav } from './nav';
import { SPACE_TABS, resolveTab, visibleTabs } from './spaces/tabs';

const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id);
const hasKey = (key: string) => Object.prototype.hasOwnProperty.call(dict, key);
const missingKeys = (keys: readonly string[]) => keys.filter((k) => !hasKey(k));
const isUnique = (xs: readonly string[]) => new Set(xs).size === xs.length;
/** Các id có sẵn từ trước W0 vẫn còn, đúng thứ tự (wave sau được chèn thêm mục). */
const keepsOrder = (xs: readonly { id: string }[], legacy: readonly string[]) =>
  ids(xs).filter((id) => legacy.includes(id));

describe('ADMIN_NAV', () => {
  it('id, đường dẫn duy nhất; nhãn có trong từ điển; icon là component', () => {
    expect(isUnique(ids(ADMIN_NAV))).toBe(true);
    expect(isUnique(ADMIN_NAV.map((e) => e.to))).toBe(true);
    expect(missingKeys(ADMIN_NAV.map((e) => e.labelKey))).toEqual([]);
    expect(ADMIN_NAV.filter((e) => !e.to.startsWith('/admin'))).toEqual([]);
    for (const e of ADMIN_NAV) expect(['function', 'object']).toContain(typeof e.icon);
  });

  it('giữ đúng thứ tự và mục hiện có', () => {
    const legacy = ['overview', 'spaces', 'users', 'invites', 'settings'];
    expect(keepsOrder(ADMIN_NAV, legacy)).toEqual(legacy);
    expect(ADMIN_NAV.filter((e) => e.end).map((e) => e.to)).toEqual(['/admin']);
  });

  it('visibleNav: admin thấy hết, biên tập viên chỉ mục editor, người khác không thấy gì', () => {
    expect(visibleNav(ADMIN_NAV, { isAdmin: true, isEditor: false })).toEqual(ADMIN_NAV);
    expect(visibleNav(ADMIN_NAV, { isAdmin: true, isEditor: true })).toEqual(ADMIN_NAV);
    const forEditor = visibleNav(ADMIN_NAV, { isAdmin: false, isEditor: true });
    expect(ids(forEditor)).toContain('spaces');
    expect(forEditor.every((e) => e.need === 'editor')).toBe(true);
    expect(ids(visibleNav(ADMIN_NAV, { isAdmin: false, isEditor: true }))).not.toContain('users');
    const fake = [
      { id: 'a', need: 'admin' as const },
      { id: 'e', need: 'editor' as const },
    ];
    expect(ids(visibleNav(fake, { isAdmin: false, isEditor: true }))).toEqual(['e']);
    expect(ids(visibleNav(fake, { isAdmin: true, isEditor: false }))).toEqual(['a', 'e']);
    expect(visibleNav(ADMIN_NAV, { isAdmin: false, isEditor: false })).toEqual([]);
  });
});

describe('menu chia nhóm (D-62)', () => {
  it('groupNav giữ đủ mục, đúng thứ tự; nhãn nhóm có trong từ điển', () => {
    const sections = groupNav(ADMIN_NAV);
    expect(ids(sections.flatMap((x) => x.entries))).toEqual(ids(ADMIN_NAV));
    expect(sections[0]?.group).toBeUndefined();
    expect(missingKeys(NAV_GROUPS.map((g) => g.labelKey))).toEqual([]);
  });

  it('biên tập viên không thấy nhóm rỗng', () => {
    const editor = visibleNav(ADMIN_NAV, { isAdmin: false, isEditor: true });
    expect(groupNav(editor).map((x) => x.group?.id)).toEqual(['content', 'ai']);
  });

  it('currentEntry: trang con thuộc mục cha, Tổng quan chỉ khớp đúng /admin', () => {
    const at = (path: string) => currentEntry(ADMIN_NAV, path)?.id;
    expect(at('/admin')).toBe('overview');
    expect(at('/admin/')).toBe('overview');
    expect(at('/admin/spaces/abc/quiz/x')).toBe('spaces');
    expect(at('/admin/import/paper')).toBe('import');
    expect(at('/admin/khong-co')).toBeUndefined();
  });
});

describe('SPACE_TABS', () => {
  it('id duy nhất, nhãn có trong từ điển, giữ thứ tự cũ', () => {
    const legacy = ['info', 'items', 'assets', 'access', 'danger'];
    expect(keepsOrder(SPACE_TABS, legacy)).toEqual(legacy);
    expect(SPACE_TABS[0]?.id).toBe('info');
    expect(isUnique(ids(SPACE_TABS))).toBe(true);
    expect(missingKeys(SPACE_TABS.map((x) => x.labelKey))).toEqual([]);
  });

  it('visibleTabs: manage thấy hết, edit chỉ tab edit, không quyền không thấy gì', () => {
    expect(visibleTabs(SPACE_TABS, { canEdit: true, canManage: true })).toEqual(SPACE_TABS);
    expect(visibleTabs(SPACE_TABS, { canEdit: false, canManage: true })).toEqual(SPACE_TABS);
    const editOnly = visibleTabs(SPACE_TABS, { canEdit: true, canManage: false });
    expect(editOnly.every((x) => x.need === 'edit')).toBe(true);
    // Truy cập: biên tập viên cùng sửa thấy nhưng các ô bị khoá (D-36); Xoá chỉ người quản lý.
    expect(keepsOrder(editOnly, ['info', 'items', 'assets', 'access', 'danger'])).toEqual([
      'info',
      'items',
      'assets',
      'access',
    ]);
    const fake = [
      { id: 'e', need: 'edit' as const },
      { id: 'm', need: 'manage' as const },
    ];
    expect(ids(visibleTabs(fake, { canEdit: true, canManage: false }))).toEqual(['e']);
    expect(ids(visibleTabs(fake, { canEdit: false, canManage: true }))).toEqual(['e', 'm']);
    expect(visibleTabs(SPACE_TABS, { canEdit: false, canManage: false })).toEqual([]);
  });

  it('resolveTab: ?tab= lạ hoặc không được thấy thì về tab đầu', () => {
    expect(resolveTab(SPACE_TABS, 'access')?.id).toBe('access');
    expect(resolveTab(SPACE_TABS, 'nope')?.id).toBe('info');
    expect(resolveTab(SPACE_TABS, null)?.id).toBe('info');
    const editOnly = visibleTabs(SPACE_TABS, { canEdit: true, canManage: false });
    expect(resolveTab(editOnly, 'danger')?.id).toBe('info');
    expect(resolveTab([], 'info')).toBeUndefined();
  });
});

const LEGACY_HELP = ['nhap-bang-ai', 'claude-project', 'loi-thuong-gap', 'du-lieu'];

describe('HELP_SECTIONS', () => {
  it('id (neo) duy nhất, tiêu đề có trong từ điển, giữ neo cũ', () => {
    expect(keepsOrder(HELP_SECTIONS, LEGACY_HELP)).toEqual(LEGACY_HELP);
    expect(isUnique(ids(HELP_SECTIONS))).toBe(true);
    expect(missingKeys(HELP_SECTIONS.map((x) => x.titleKey))).toEqual([]);
    for (const s of HELP_SECTIONS) {
      expect(s.id).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('visibleSections: không đặt need = mọi người; editor/admin lọc đúng', () => {
    const xs = [
      { id: 'all' },
      { id: 'ed', need: 'editor' as const },
      { id: 'ad', need: 'admin' as const },
    ];
    expect(ids(visibleSections(xs, { isAdmin: false, isEditor: false }))).toEqual(['all']);
    expect(ids(visibleSections(xs, { isAdmin: false, isEditor: true }))).toEqual(['all', 'ed']);
    expect(ids(visibleSections(xs, { isAdmin: true, isEditor: false }))).toEqual([
      'all',
      'ed',
      'ad',
    ]);
    // Mục có từ trước W0 ai cũng đọc được.
    const guest = visibleSections(HELP_SECTIONS, { isAdmin: false, isEditor: false });
    expect(keepsOrder(guest, LEGACY_HELP)).toEqual(LEGACY_HELP);
  });
});
