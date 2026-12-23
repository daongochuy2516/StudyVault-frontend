import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { RequireAccount, RequireRole } from './auth/guards';
import { AppLayout } from './components/AppLayout';
import { PageSkeleton } from './components/ui';
import { PasswordSetupGuard } from './features/auth/PasswordSetupGuard';
import { NotFoundPage } from './features/errors/NotFoundPage';
import { RouteErrorPage } from './features/errors/RouteErrorPage';
import { HomePage } from './features/home/HomePage';
import { ItemPage } from './features/space/ItemPage';
import { SpaceGate } from './features/space/SpaceGate';

// Trang tài khoản tải lười: người học chỉ xem không gian không cần form đăng nhập / Turnstile.
const LoginPage = lazy(() =>
  import('./features/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const SignupPage = lazy(() =>
  import('./features/auth/SignupPage').then((m) => ({ default: m.SignupPage })),
);
// Link email (P6-06, D-48): quên mật khẩu, đặt lại mật khẩu, chào mừng người được mời.
const ForgotPasswordPage = lazy(() =>
  import('./features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import('./features/auth/PasswordLinkPage').then((m) => ({ default: m.ResetPasswordPage })),
);
const WelcomePage = lazy(() =>
  import('./features/auth/PasswordLinkPage').then((m) => ({ default: m.WelcomePage })),
);
// Link trong thư mang token_hash về đây; chỉ dùng khi người dùng bấm xác nhận (10 §4b, D-58).
const ConfirmEmailLinkPage = lazy(() =>
  import('./features/auth/ConfirmEmailLinkPage').then((m) => ({
    default: m.ConfirmEmailLinkPage,
  })),
);
const AccountPage = lazy(() =>
  import('./features/account/AccountPage').then((m) => ({ default: m.AccountPage })),
);
const HelpPage = lazy(() => import('./features/help/HelpPage'));
const MePage = lazy(() => import('./features/progress/MePage'));
// Tìm kiếm toàn site (P6-10, 019_search): ai cũng vào được, kết quả theo quyền xem.
const SearchPage = lazy(() => import('./features/search/SearchPage'));

// Admin tải lười (chunk riêng): người học không phải tải code quản trị.
const AdminLayout = lazy(() => import('./features/admin/AdminLayout'));
const AdminHomePage = lazy(() => import('./features/admin/AdminHomePage'));
const AdminSpacesPage = lazy(() => import('./features/admin/spaces/AdminSpacesPage'));
const SpaceCreatePage = lazy(() => import('./features/admin/spaces/SpaceCreatePage'));
const SpaceEditorPage = lazy(() => import('./features/admin/spaces/SpaceEditorPage'));
const QuizEditorPage = lazy(() => import('./features/admin/quiz/QuizEditorPage'));
const LessonEditorPage = lazy(() => import('./features/admin/lesson/LessonEditorPage'));
const ImportWizardPage = lazy(() => import('./features/admin/import/ImportWizardPage'));
const AdminUsersPage = lazy(() => import('./features/admin/people/AdminUsersPage'));
const AdminUserDetailPage = lazy(() => import('./features/admin/people/AdminUserDetailPage'));
const AdminInvitesPage = lazy(() => import('./features/admin/people/AdminInvitesPage'));
const AdminSettingsPage = lazy(() => import('./features/admin/people/AdminSettingsPage'));
const PromptsPage = lazy(() => import('./features/admin/prompts/PromptsPage'));
const TrashPage = lazy(() => import('./features/admin/trash/TrashPage'));
const AuditPage = lazy(() => import('./features/admin/audit/AuditPage'));
const StatusPage = lazy(() => import('./features/admin/status/StatusPage'));
// Batch E: trình nhập đề thi PDF (D-53), trang tạo prompt cho AI của người dùng (Phase 7, D-54).
const PaperImportPage = lazy(() => import('./features/admin/paper/PaperImportPage'));
const OnboardingPage = lazy(() => import('./features/admin/onboarding/OnboardingPage'));

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageSkeleton variant="detail" />}>{children}</Suspense>;
}

// Bảng route đầy đủ: docs/project/baseline/09-ui-ux.md §2.
export const routes: RouteObject[] = [
  {
    // PasswordSetupGuard: người được mời chưa đặt mật khẩu luôn về /welcome (D-48).
    element: (
      <PasswordSetupGuard>
        <AppLayout />
      </PasswordSetupGuard>
    ),
    // Lỗi trong khung (AppLayout) → trang lỗi thay cả trang; lỗi trong một trang con → giữ thanh trên.
    errorElement: <RouteErrorPage />,
    children: [
      {
        errorElement: <RouteErrorPage />,
        children: [
          { index: true, element: <HomePage /> },
          {
            path: 'login',
            element: (
              <Lazy>
                <LoginPage />
              </Lazy>
            ),
          },
          {
            path: 'signup',
            element: (
              <Lazy>
                <SignupPage />
              </Lazy>
            ),
          },
          {
            path: 'forgot-password',
            element: (
              <Lazy>
                <ForgotPasswordPage />
              </Lazy>
            ),
          },
          {
            path: 'reset-password',
            element: (
              <Lazy>
                <ResetPasswordPage />
              </Lazy>
            ),
          },
          {
            path: 'welcome',
            element: (
              <Lazy>
                <WelcomePage />
              </Lazy>
            ),
          },
          {
            path: 'auth/confirm',
            element: (
              <Lazy>
                <ConfirmEmailLinkPage />
              </Lazy>
            ),
          },
          {
            path: 'account',
            element: (
              <RequireAccount>
                <Lazy>
                  <AccountPage />
                </Lazy>
              </RequireAccount>
            ),
          },
          {
            path: 'me',
            element: (
              <RequireAccount>
                <Lazy>
                  <MePage />
                </Lazy>
              </RequireAccount>
            ),
          },
          {
            path: 'help',
            element: (
              <Lazy>
                <HelpPage />
              </Lazy>
            ),
          },
          {
            path: 'search',
            element: (
              <Lazy>
                <SearchPage />
              </Lazy>
            ),
          },
          { path: 's/:spaceSlug', element: <SpaceGate /> },
          {
            path: 's/:spaceSlug/:itemSlug',
            element: <SpaceGate>{(access) => <ItemPage access={access} />}</SpaceGate>,
          },
          {
            path: 'admin',
            element: (
              // Biên tập viên vào được khu quản trị (không gian, trình soạn, nhập bằng AI); người dùng,
              // mã mời, cài đặt chặn riêng bằng need="admin" ở route con (D-36).
              <RequireRole need="editor">
                <Lazy>
                  <AdminLayout />
                </Lazy>
              </RequireRole>
            ),
            children: [
              {
                // Lỗi trong một trang quản trị: giữ menu trái và thanh trên.
                errorElement: <RouteErrorPage />,
                children: [
                  {
                    index: true,
                    element: (
                      <Lazy>
                        <AdminHomePage />
                      </Lazy>
                    ),
                  },
                  {
                    path: 'spaces',
                    element: (
                      <Lazy>
                        <AdminSpacesPage />
                      </Lazy>
                    ),
                  },
                  {
                    path: 'spaces/new',
                    element: (
                      <Lazy>
                        <SpaceCreatePage />
                      </Lazy>
                    ),
                  },
                  {
                    path: 'spaces/:spaceId',
                    element: (
                      <Lazy>
                        <SpaceEditorPage />
                      </Lazy>
                    ),
                  },
                  {
                    path: 'spaces/:spaceId/quiz/:itemId',
                    element: (
                      <Lazy>
                        <QuizEditorPage />
                      </Lazy>
                    ),
                  },
                  {
                    path: 'spaces/:spaceId/lesson/:itemId',
                    element: (
                      <Lazy>
                        <LessonEditorPage />
                      </Lazy>
                    ),
                  },
                  {
                    path: 'import',
                    element: (
                      <Lazy>
                        <ImportWizardPage />
                      </Lazy>
                    ),
                  },
                  {
                    // Đề thi PDF + bảng đáp án (D-53): như trình nhập, biên tập viên vào được.
                    path: 'import/paper',
                    element: (
                      <Lazy>
                        <PaperImportPage />
                      </Lazy>
                    ),
                  },
                  {
                    // Tạo prompt cho AI của người dùng (Phase 7, D-54): như trình nhập.
                    path: 'agent',
                    element: (
                      <Lazy>
                        <OnboardingPage />
                      </Lazy>
                    ),
                  },
                  {
                    path: 'users',
                    element: (
                      <RequireRole need="admin">
                        <Lazy>
                          <AdminUsersPage />
                        </Lazy>
                      </RequireRole>
                    ),
                  },
                  {
                    path: 'users/:userId',
                    element: (
                      <RequireRole need="admin">
                        <Lazy>
                          <AdminUserDetailPage />
                        </Lazy>
                      </RequireRole>
                    ),
                  },
                  {
                    path: 'invites',
                    element: (
                      <RequireRole need="admin">
                        <Lazy>
                          <AdminInvitesPage />
                        </Lazy>
                      </RequireRole>
                    ),
                  },
                  {
                    path: 'settings',
                    element: (
                      <RequireRole need="admin">
                        <Lazy>
                          <AdminSettingsPage />
                        </Lazy>
                      </RequireRole>
                    ),
                  },
                  {
                    path: 'prompts',
                    element: (
                      <RequireRole need="admin">
                        <Lazy>
                          <PromptsPage />
                        </Lazy>
                      </RequireRole>
                    ),
                  },
                  {
                    // Thùng rác (015_trash): biên tập viên thấy nội dung của mình, admin thấy hết.
                    path: 'trash',
                    element: (
                      <Lazy>
                        <TrashPage />
                      </Lazy>
                    ),
                  },
                  {
                    // Nhật ký thao tác (017_audit): toàn bộ chỉ admin; biên tập viên xem ở tab của không gian.
                    path: 'audit',
                    element: (
                      <RequireRole need="admin">
                        <Lazy>
                          <AuditPage />
                        </Lazy>
                      </RequireRole>
                    ),
                  },
                  {
                    // Tình trạng hệ thống (021_ops_stats): chỉ admin (route + admin_status()).
                    path: 'status',
                    element: (
                      <RequireRole need="admin">
                        <Lazy>
                          <StatusPage />
                        </Lazy>
                      </RequireRole>
                    ),
                  },
                  // Trong khung quản trị: địa chỉ lạ vẫn còn menu để đi tiếp.
                  { path: '*', element: <NotFoundPage /> },
                ],
              },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export function createAppRouter() {
  return createBrowserRouter(routes);
}
