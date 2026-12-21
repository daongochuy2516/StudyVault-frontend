import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthState } from './AuthContext';
import { hasRole, RequireRole } from './guards';

const h = vi.hoisted(() => ({ auth: {} as Partial<AuthState> }));
vi.mock('./AuthContext', () => ({ useAuth: () => h.auth }));
vi.mock('../features/errors/NotFoundPage', () => ({ NotFoundPage: () => <p>404</p> }));

const who = {
  admin: { isAccount: true, isAdmin: true, isEditor: false },
  editor: { isAccount: true, isAdmin: false, isEditor: true },
  member: { isAccount: true, isAdmin: false, isEditor: false },
  // AuthProvider không bao giờ tạo trạng thái này, nhưng guard vẫn phải chặn.
  notAccount: { isAccount: false, isAdmin: true, isEditor: true },
};

describe('hasRole', () => {
  it('editor = biên tập viên hoặc admin; admin = chỉ admin', () => {
    expect(hasRole(who.admin, 'admin')).toBe(true);
    expect(hasRole(who.admin, 'editor')).toBe(true);
    expect(hasRole(who.editor, 'editor')).toBe(true);
    expect(hasRole(who.editor, 'admin')).toBe(false);
    expect(hasRole(who.member, 'editor')).toBe(false);
    expect(hasRole(who.notAccount, 'editor')).toBe(false);
  });
});

function renderAt(need: 'admin' | 'editor') {
  return render(
    <MemoryRouter initialEntries={['/admin/users']}>
      <Routes>
        <Route
          path="/admin/users"
          element={
            <RequireRole need={need}>
              <p>Trang được bảo vệ</p>
            </RequireRole>
          }
        />
        <Route path="/login" element={<p>Đăng nhập</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  h.auth = { status: 'ready', ...who.member };
});

describe('RequireRole', () => {
  it('biên tập viên vào được route need="editor", không vào được need="admin" (404)', () => {
    h.auth = { status: 'ready', ...who.editor };
    const { unmount } = renderAt('editor');
    expect(screen.getByText('Trang được bảo vệ')).toBeVisible();
    unmount();
    renderAt('admin');
    expect(screen.getByText('404')).toBeVisible();
  });

  it('thành viên: 404 ở cả hai', () => {
    renderAt('editor');
    expect(screen.getByText('404')).toBeVisible();
  });

  it('chưa đăng nhập: sang /login', () => {
    h.auth = { status: 'ready', ...who.notAccount };
    renderAt('editor');
    expect(screen.getByText('Đăng nhập')).toBeVisible();
  });
});
