import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fetchProfile, getSession, onAuthChange, touchLastSeen } from '../api/auth';
import { queryKeys } from '../api/keys';
import { storedSessionUid } from '../api/offline';
import { AuthContext, type AuthState } from './AuthContext';
import { browserLocalStorage, GUEST, sweepLocalIdentityData } from './identitySweep';

/** Dữ liệu phụ thuộc quyền xem (RLS). Key không chứa danh tính nên phải dọn khi danh tính đổi. */
const IDENTITY_SCOPED_KEYS = [
  queryKeys.spaces.all,
  queryKeys.items.all,
  queryKeys.files.all,
  queryKeys.lessons.all,
  queryKeys.itemFiles.all,
  queryKeys.assets.all,
  queryKeys.invites,
  queryKeys.inviteCheckAll,
  queryKeys.adminUsers,
  queryKeys.progress.all,
  queryKeys.annotations.all,
  queryKeys.imports.all,
  queryKeys.prompts.all,
  queryKeys.quizzes.all,
  queryKeys.exams.all,
  queryKeys.offline.all,
  queryKeys.trash.all,
  queryKeys.searchAll,
  queryKeys.audit.all,
  queryKeys.embeds.all,
  queryKeys.ops.all,
  queryKeys.views.all,
  queryKeys.wallpapers.all,
] as const;

function invalidateIdentityData(queryClient: QueryClient) {
  return Promise.all(
    IDENTITY_SCOPED_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}

/**
 * Danh tính đổi (đăng nhập, đăng xuất, đổi tài khoản, phiên ẩn danh hết hạn): reset để cache của
 * người trước không hiện cho người sau, kể cả query đang không mở (invalidate chỉ đánh dấu cũ,
 * dữ liệu cũ vẫn hiện khi mount lại / khi offline).
 * Riêng khách → phiên ẩn danh vừa tạo để mở khoá: quyền chỉ rộng thêm, không lộ gì; chỉ invalidate
 * để trang khoá không bị thay bằng khung chờ giữa lúc đang gửi mật khẩu.
 */
function onIdentityChange(queryClient: QueryClient, prev: string | null, next: Session | null) {
  if (prev === null && next?.user.is_anonymous) {
    void invalidateIdentityData(queryClient);
    return;
  }
  for (const queryKey of IDENTITY_SCOPED_KEYS) void queryClient.resetQueries({ queryKey });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  // Danh tính của phiên trước: undefined = chưa đọc phiên lần nào; null = không có phiên.
  // Phiên ẩn danh (khách mở khoá) là một danh tính riêng.
  const identityRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;

    function applySession(s: Session | null, event?: AuthChangeEvent) {
      setSession(s);
      setSessionLoaded(true);
      // Dữ liệu cục bộ của người trước trên máy (phiên quiz dở, nháp soạn). Không có phiên trong
      // sự kiện thì lấy phiên còn lưu (mất mạng: token hết hạn nhưng vẫn là người đó).
      sweepLocalIdentityData(s?.user.id ?? storedSessionUid() ?? GUEST, browserLocalStorage());
      const prev = identityRef.current;
      const next = s?.user.id ?? null;
      identityRef.current = next;
      if (prev !== undefined && prev !== next) {
        onIdentityChange(queryClient, prev, s);
      } else if (event === 'USER_UPDATED') {
        void invalidateIdentityData(queryClient);
      }
    }

    getSession().then((s) => {
      if (alive) applySession(s);
    });
    const unsubscribe = onAuthChange((event, s) => applySession(s, event));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [queryClient]);

  const user = session?.user ?? null;
  const isAnonymous = Boolean(user?.is_anonymous);
  const userId = user && !isAnonymous ? user.id : null;

  const profileQuery = useQuery({
    queryKey: queryKeys.auth.profile(userId),
    queryFn: () => (userId ? fetchProfile(userId) : Promise.resolve(null)),
    enabled: sessionLoaded,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (userId) void touchLastSeen();
  }, [userId]);

  const value = useMemo<AuthState>(() => {
    const profile = profileQuery.data ?? null;
    const isDisabled = Boolean(profile?.disabled);
    const isAccount = Boolean(profile) && !isDisabled && !isAnonymous;
    const isAdmin = isAccount && profile?.role === 'admin';
    const isEditor = isAccount && profile?.role === 'editor';
    return {
      status: !sessionLoaded || (userId !== null && profileQuery.isPending) ? 'loading' : 'ready',
      session,
      user,
      profile,
      isAnonymous,
      isAccount,
      isAdmin,
      isEditor,
      canCreateSpace: isAdmin || isEditor,
      isDisabled,
      refreshProfile: async () => {
        await queryClient.invalidateQueries({ queryKey: queryKeys.auth.profile(userId) });
      },
    };
  }, [
    profileQuery.data,
    profileQuery.isPending,
    sessionLoaded,
    session,
    user,
    userId,
    isAnonymous,
    queryClient,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
