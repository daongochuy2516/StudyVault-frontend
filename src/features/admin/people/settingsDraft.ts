import type { SiteSettings } from '../../../api/settings';
import { normalizeTtl } from './format';

/** Bản nháp form Cài đặt: chuỗi thô người dùng đang gõ. */
export interface Draft {
  site_name: string;
  tagline: string;
  default_grant_ttl: string;
  signup_enabled: boolean;
}

export function toDraft(s: SiteSettings): Draft {
  return {
    site_name: s.site_name,
    tagline: s.tagline ?? '',
    default_grant_ttl: normalizeTtl(s.default_grant_ttl),
    signup_enabled: s.signup_enabled,
  };
}

/** Chỉ các trường đã đổi so với bản trên server (gửi ít cột, tránh ghi đè thay đổi của tab khác). */
export function diffSettings(base: Draft, draft: Draft): Partial<Draft> {
  const patch: Partial<Draft> = {};
  if (draft.site_name.trim() !== base.site_name) patch.site_name = draft.site_name.trim();
  if (draft.tagline.trim() !== base.tagline) patch.tagline = draft.tagline.trim();
  if (draft.default_grant_ttl !== base.default_grant_ttl)
    patch.default_grant_ttl = draft.default_grant_ttl;
  if (draft.signup_enabled !== base.signup_enabled) patch.signup_enabled = draft.signup_enabled;
  return patch;
}
