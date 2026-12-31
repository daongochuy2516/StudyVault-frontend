import type { TranslationKey } from '../i18n/vi';
import { t } from '../i18n/t';

/** Lỗi đã chuẩn hoá của tầng api: `code` là mã ngắn (từ Postgres raise, Auth, Edge Function). */
export class ApiError extends Error {
  readonly code: string;
  readonly status?: number;
  /** Chi tiết máy đọc được kèm mã (vd. `number_conflict` → "p1#12"), nếu có. */
  readonly detail?: string;

  constructor(
    code: string,
    status?: number,
    options?: { cause?: unknown; detail?: string | null },
  ) {
    super(code, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    if (options?.detail) this.detail = options.detail;
  }
}

const CODE_TO_KEY: Record<string, TranslationKey> = {
  not_configured: 'error.notConfigured',
  network: 'error.network',
  forbidden: 'error.forbidden',
  unauthorized: 'error.unauthorized',
  not_found: 'error.notFound',
  invalid_credentials: 'error.invalidCredentials',
  email_not_confirmed: 'error.emailNotConfirmed',
  email_exists: 'error.emailExists',
  user_already_exists: 'error.emailExists',
  weak_password: 'error.weakPassword',
  invite_invalid: 'error.inviteInvalid',
  invite_required: 'error.inviteRequired',
  invite_not_found: 'error.inviteNotFound',
  invite_expired: 'error.inviteExpired',
  invite_used_up: 'error.inviteUsedUp',
  invite_revoked: 'error.inviteRevoked',
  signup_disabled: 'error.signupDisabled',
  captcha_failed: 'error.captcha',
  rate_limited: 'error.rateLimited',
  over_request_rate_limit: 'error.rateLimited',
  over_email_send_rate_limit: 'error.rateLimited',
  last_admin: 'error.lastAdmin',
  slug_taken: 'error.slugTaken',
  slug_invalid: 'error.slugInvalid',
  password_required: 'error.passwordRequired',
  invalid_password_length: 'error.passwordLength',
  too_large: 'error.tooLarge',
  unsupported_type: 'error.unsupportedType',
  storage_not_configured: 'error.storageNotConfigured',
  invalid_input: 'error.invalidInput',
  user_banned: 'error.userBanned',
  same_password: 'error.samePassword',
  reauthentication_needed: 'error.reauthNeeded',
  invalid_email: 'error.invalidEmail',
  email_address_invalid: 'error.invalidEmail',
  invalid_name: 'error.invalidName',
  invalid_role: 'error.invalidRole',
  invalid_expiry: 'error.invalidExpiry',
  invalid_ids: 'error.listChanged',
  invalid_question: 'error.invalidQuestion',
  invalid_settings: 'error.invalidSettings',
  number_conflict: 'error.numberConflict',
  section_key_taken: 'error.sectionKeyTaken',
  // 009_lessons_files
  item_type_mismatch: 'error.itemTypeMismatch',
  invalid_lesson: 'error.invalidLesson',
  invalid_file: 'error.invalidFile',
  invalid_asset: 'error.invalidAsset',
  asset_name_taken: 'error.assetNameTaken',
  asset_path_taken: 'error.assetPathTaken',
  asset_immutable: 'error.assetImmutable',
  edit_conflict: 'error.editConflict',
  // Edge Function `files`
  invalid_path: 'error.invalidInput',
  invalid_paths: 'error.invalidInput',
  invalid_size: 'error.invalidInput',
  // 014_annotations
  invalid_annotation: 'error.invalidAnnotation',
  annotation_limit: 'error.annotationLimit',
  storage_unavailable: 'error.storageUnavailable',
  // 011_editor_members
  owner_implicit: 'members.error.ownerImplicit',
  not_editor_account: 'members.error.notEditorAccount',
  // 012_import_history
  not_latest: 'importHistory.error.notLatest',
  already_undone: 'importHistory.error.alreadyUndone',
  not_undoable: 'importHistory.error.notUndoable',
  stale: 'importHistory.error.stale',
  undo_conflict: 'importHistory.error.undoConflict',
  // admin-users invite / send-link, link email (W14, D-48)
  smtp_not_configured: 'emailAuth.error.smtpNotConfigured',
  user_not_found: 'emailAuth.error.userNotFound',
  invalid_delivery: 'emailAuth.error.invalidDelivery',
  otp_expired: 'emailAuth.error.otpExpired',
  email_mismatch: 'emailAuth.error.emailMismatch',
  not_pending: 'emailAuth.error.notPending',
  // 015_trash (W2, D-42)
  in_trash: 'trash.error.inTrash',
  space_in_trash: 'trash.error.spaceInTrash',
  not_in_trash: 'trash.error.notInTrash',
  // 018_duplicate + Edge Function `files` action `copy` (W4, D-44)
  asset_name_conflict: 'duplicate.error.assetConflictShort',
  invalid_pairs: 'error.invalidInput',
  // Edge Function `restore` (D-67)
  restore_not_configured: 'ops.restore.error.notConfigured',
  restore_not_trusted: 'ops.restore.error.notTrusted',
  restore_not_ready: 'ops.restore.error.notReady',
  restore_in_progress: 'ops.restore.error.inProgress',
  email_failed: 'ops.restore.error.emailFailed',
  code_expired: 'ops.restore.error.codeExpired',
  code_wrong: 'ops.restore.error.codeWrong',
  // 023_exam_grading (D-51)
  expired: 'examGrading.error.expired',
  not_submitted: 'examGrading.error.notSubmitted',
  // 040_wallpapers (D-78)
  not_an_image: 'wallpaper.error.notImage',
  wallpaper_full: 'wallpaper.error.full',
  wallpaper_slot_taken: 'wallpaper.error.slotTaken',
  wallpaper_storage_full: 'wallpaper.error.storageFull',
};

/** Mã kèm detail (`mã:detail`) có thông báo riêng, chính xác hơn thông báo chung của mã. */
const CODE_DETAIL_TO_KEY: Record<string, TranslationKey> = {
  'invalid_lesson:body': 'error.invalidLesson.body',
  'invalid_lesson:tags': 'error.invalidLesson.tags',
  'invalid_lesson:toc': 'error.invalidLesson.toc',
  'invalid_lesson:layout': 'error.invalidLesson.layout',
  'invalid_file:size_bytes': 'error.invalidFile.size',
  'invalid_file:mime': 'error.invalidFile.mime',
  'invalid_asset:name': 'error.invalidAsset.name',
  'invalid_asset:size_bytes': 'error.invalidAsset.size',
  'invalid_asset:mime': 'error.invalidAsset.mime',
  'invalid_input:title': 'error.invalidInput.title',
  'invalid_input:summary': 'error.invalidInput.summary',
  'item_type_mismatch:annotation': 'error.annotationItemType',
  // 015_trash: slug đang bị một mục / không gian trong thùng rác giữ.
  'slug_taken:in_trash': 'trash.error.slugInTrash',
  // 023_exam_grading / 025_fork_toggle: forbidden (42501) kèm lý do ở detail, để hàng chờ cũ
  // (outbox PERMANENT_CODES) vẫn bỏ được lượt bị từ chối thay vì kẹt.
  'forbidden:mode_not_allowed:practice': 'examGrading.error.practiceNotAllowed',
  'forbidden:mode_not_allowed:exam': 'examGrading.error.examNotAllowed',
  'forbidden:exam_server_only': 'examGrading.error.examServerOnly',
  'forbidden:accounts_only': 'examGrading.error.accountsOnly',
  'forbidden:online_start_required': 'examGrading.fixed.offlineStart',
  'not_found:exam_gone': 'examGrading.fixed.gone',
  'forbidden:secret_quiz': 'examGrading.error.secretQuiz',
  'forbidden:duplicate_disabled': 'examGrading.error.duplicateDisabled',
  'invalid_input:question_ids': 'examGrading.error.noQuestions',
  'too_large:saves': 'examGrading.error.tooManySaves',
};

export function errorKey(error: unknown): TranslationKey {
  if (!(error instanceof ApiError)) return 'error.unknown';
  const byDetail = error.detail ? CODE_DETAIL_TO_KEY[`${error.code}:${error.detail}`] : undefined;
  return byDetail ?? CODE_TO_KEY[error.code] ?? 'error.unknown';
}

/** Chuỗi lỗi đã dịch, dùng cho toast. */
export function errorMessage(error: unknown): string {
  return t(errorKey(error));
}

/**
 * Lỗi không biết server đã làm hay chưa (mất mạng, lỗi lạ): giao dịch có thể đã commit, chỉ mất
 * phản hồi. Đừng dọn dẹp theo kiểu "server đã từ chối" khi gặp lỗi này.
 */
export function isAmbiguousError(error: unknown): boolean {
  return (
    !(error instanceof ApiError) ||
    error.code === 'network' ||
    error.code === 'unknown' ||
    // Phản hồi sai dạng (zod, src/api/exams.ts): server đã trả lời, có thể đã làm xong.
    error.code === 'bad_response'
  );
}

type PgLike = { code?: string; message?: string; details?: string | null; hint?: string | null };

/** Lỗi PostgREST / Postgres → ApiError. Mã do hàm SQL raise (P0001, P0002 no_data_found cho
 *  `not_found`) nằm ở `message`. */
export function fromPostgrest(error: PgLike, status?: number): ApiError {
  const msg = error.message ?? '';
  if ((error.code === 'P0001' || error.code === 'P0002') && /^[a-z_]+$/.test(msg))
    return new ApiError(msg, status, { detail: error.details });
  // Chuỗi không phải uuid (vd. /admin/spaces/not-a-uuid) thì coi như không có dòng đó.
  if (error.code === '22P02' && /type uuid/i.test(msg))
    return new ApiError('not_found', status, { cause: error });
  // forbidden giữ một mã (hàng chờ cũ nhận ra); lý do máy đọc được (023: mode_not_allowed:exam…)
  // nằm ở detail.
  if (error.code === '42501')
    return new ApiError('forbidden', status, { cause: error, detail: error.details });
  if (error.code === 'PGRST301' || error.code === 'PGRST303')
    return new ApiError('unauthorized', status, { cause: error });
  if (error.code === '23505') {
    if (/slug/.test(msg + (error.details ?? ''))) return new ApiError('slug_taken', status);
    return new ApiError('invalid_input', status, { cause: error });
  }
  if (error.code === '23514' || error.code === '22023' || error.code === '22P02') {
    if (/slug/.test(msg)) return new ApiError('slug_invalid', status);
    if (/^[a-z_]+$/.test(msg)) return new ApiError(msg, status, { detail: error.details });
    return new ApiError('invalid_input', status, { cause: error });
  }
  if (error.code === 'PGRST116') return new ApiError('not_found', status);
  if (/fetch|network/i.test(msg)) return new ApiError('network', status, { cause: error });
  return new ApiError('unknown', status, { cause: error });
}

type AuthLike = { code?: string; message?: string; status?: number; name?: string };

/** Lỗi Supabase Auth → ApiError. */
export function fromAuth(error: AuthLike, context?: 'signup'): ApiError {
  const code = error.code ?? '';
  const msg = error.message ?? '';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg))
    return new ApiError('invalid_credentials', error.status);
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(msg))
    return new ApiError('email_exists', error.status);
  if (code === 'weak_password') return new ApiError('weak_password', error.status);
  if (code.startsWith('captcha') || /captcha/i.test(msg)) return new ApiError('captcha_failed');
  if (code.startsWith('over_') || error.status === 429) return new ApiError('rate_limited');
  // Trigger handle_new_user chạy lúc commit; GoTrue chỉ báo lỗi chung ("Database error saving new
  // user" hoặc unexpected_failure). Trang /signup đã gọi check_invite trước nên lỗi này ≈ mã mời.
  if (context === 'signup' && (error.status === 500 || /database error/i.test(msg)))
    return new ApiError('invite_invalid', error.status);
  if (error.name === 'AuthRetryableFetchError' || /fetch/i.test(msg))
    return new ApiError('network', error.status);
  if (code) return new ApiError(code, error.status);
  return new ApiError('unknown', error.status, { cause: error });
}
