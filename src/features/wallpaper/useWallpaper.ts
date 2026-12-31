import { storedAccountUid } from '../../api/offline';
import { useWallpaperImage, useWallpaperState } from '../../api/wallpapers';
import { useAuth, type AuthState } from '../../auth/AuthContext';
import { useGuestWallpaper } from './guestStore';
import { cleanLook, type WallpaperLook } from './look';

/**
 * Tài khoản có hình nền riêng, hoặc null = khách (kể cả phiên ẩn danh, tài khoản bị khoá). Đang đọc
 * phiên hoặc mất mạng thì theo phiên còn lưu trên máy, để hình nền hiện ngay lúc mở trang. Không dựa
 * vào isAccount: hồ sơ tải lỗi thì isAccount cũng là false, mà người đó vẫn là thành viên.
 */
export function wallpaperUid(auth: Pick<AuthState, 'isAnonymous' | 'isDisabled' | 'user'>) {
  if (auth.user) return auth.isAnonymous || auth.isDisabled ? null : auth.user.id;
  return storedAccountUid();
}

const blobUrls = new WeakMap<Blob, string>();

/**
 * URL tạm của ảnh, mỗi Blob một URL dùng chung cho hình nền và các ô chọn. Không thu hồi: Blob nằm
 * trong cache truy vấn, tối đa vài ảnh mỗi lần mở trang, đóng trang là hết.
 */
export function blobUrl(blob: Blob | undefined): string | null {
  if (!blob || typeof URL.createObjectURL !== 'function') return null;
  let url = blobUrls.get(blob);
  if (url === undefined) {
    url = URL.createObjectURL(blob);
    blobUrls.set(blob, url);
  }
  return url;
}

export interface CurrentWallpaper extends WallpaperLook {
  url: string;
}

/** Hình nền đang dùng của người đang xem; null = không có (hoặc ảnh chưa tải xong). */
export function useWallpaper(): CurrentWallpaper | null {
  const auth = useAuth();
  const uid = wallpaperUid(auth);
  const guest = useGuestWallpaper();
  const { data: state } = useWallpaperState(uid, auth.isAccount);
  const active = state?.wallpapers.find((w) => w.id === state.active_id);
  const image = useWallpaperImage(uid, active);
  const accountUrl = active ? blobUrl(image.data) : null;

  if (uid === null) {
    if (!guest.image || !guest.active) return null;
    return { url: guest.image, cover: guest.cover, blur: guest.blur };
  }
  if (!state || !accountUrl) return null;
  return { url: accountUrl, ...cleanLook(state) };
}
