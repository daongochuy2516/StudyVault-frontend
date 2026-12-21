import { ImageUp, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isValidAssetName, useAssetMutations } from '../../../api/assets';
import { errorMessage } from '../../../api/errors';
import { Badge, Button, IconButton, useNotify } from '../../../components/ui';
import { assetRefs } from '../../../formats/warnings';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { ImportPayload } from '../../quiz/types';
import { prepareAsset, type PreparedAsset } from '../lesson/imageUpload';

/*
  Ảnh `asset:` còn thiếu ở bước Kiểm tra của wizard (P4-21, batch E D-52).
  - immediate (bài học): tải lên ngay thành ảnh dùng chung của không gian đích.
  - deferred (quiz): chỉ chọn tệp, giữ trong bộ nhớ (usePendingAssets, không vào localStorage); bước
    Lưu tải lên thành ảnh riêng của quiz SAU khi quiz đích có (quiz mới chưa có id) và TRƯỚC
    import_quiz. Xem trước dùng blob URL của tệp đã chọn.
  Tên ảnh do nội dung quy định (`asset:<tên>`): giữ nguyên tên, chỉ thu nhỏ / mã hoá lại ảnh.
*/

export interface PendingAsset extends PreparedAsset {
  /** blob: URL để xem trước (thu hồi khi bỏ / đổi tệp hoặc rời wizard). */
  url: string;
}

export type PendingAssets = ReadonlyMap<string, PendingAsset>;

/** Tên ảnh `asset:` mà quiz dán vào gọi tới (đề, phương án, lời giải), không trùng, theo thứ tự gặp. */
export function payloadAssetRefs(payload: ImportPayload | null): string[] {
  const names = new Set<string>();
  for (const section of payload?.sections ?? []) {
    for (const q of section.questions) {
      for (const md of [q.stem_md, ...q.options.map((o) => o.md), q.explanation_md ?? '']) {
        for (const name of assetRefs(md)) names.add(name);
      }
    }
  }
  return [...names];
}

const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/avif,application/pdf';

function createUrl(blob: Blob): string {
  try {
    return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : '';
  } catch {
    // Không tạo được blob URL: vẫn giữ tệp để tải lên, chỉ không có ảnh xem trước.
    return '';
  }
}

function revokeUrl(url: string) {
  if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
}

/**
 * Ảnh đã chọn chờ tải lên khi lưu (theo tên asset). Blob URL tạo ngoài hàm cập nhật state (StrictMode
 * gọi hàm cập nhật hai lần) và thu hồi trong effect khi tệp bị bỏ / thay, hoặc khi gỡ wizard.
 */
export function usePendingAssets() {
  const [pending, setPending] = useState<PendingAssets>(() => new Map());
  const latest = useRef(pending);
  useLayoutEffect(() => {
    const prev = latest.current;
    latest.current = pending;
    const live = new Set([...pending.values()].map((p) => p.url));
    for (const p of prev.values()) if (!live.has(p.url)) revokeUrl(p.url);
  }, [pending]);
  useEffect(
    () => () => {
      for (const p of latest.current.values()) revokeUrl(p.url);
      latest.current = new Map();
    },
    [],
  );
  const put = useCallback((name: string, prepared: PreparedAsset) => {
    const entry: PendingAsset = { ...prepared, name, url: createUrl(prepared.blob) };
    setPending((prev) => new Map(prev).set(name, entry));
  }, []);
  const remove = useCallback((names: readonly string[]) => {
    setPending((prev) => {
      if (!names.some((n) => prev.has(n))) return prev;
      const next = new Map(prev);
      for (const n of names) next.delete(n);
      return next;
    });
  }, []);
  const clear = useCallback(() => setPending((prev) => (prev.size === 0 ? prev : new Map())), []);
  return { pending, put, remove, clear };
}

interface BaseProps {
  /** Tên còn thiếu trong không gian đích (không tính ảnh đã chọn chờ tải). */
  missing: readonly string[];
  /** Mọi tên đã có trong không gian (ảnh riêng của mục khác: không tải trùng tên được). */
  takenAssetNames?: ReadonlySet<string>;
}

export interface ImmediateProps extends BaseProps {
  mode: 'immediate';
  spaceId: string;
  /** null = ảnh dùng chung của không gian. */
  itemId: string | null;
}

export interface DeferredProps extends BaseProps {
  mode: 'deferred';
  pending: PendingAssets;
  onPick: (name: string, prepared: PreparedAsset) => void;
  onRemove: (name: string) => void;
}

export type MissingAssetsPanelProps = ImmediateProps | DeferredProps;

/** Danh sách ảnh thiếu, mỗi tên một nút tải lên (ngay) hoặc chọn tệp (tải khi lưu). */
export function MissingAssetsPanel(props: MissingAssetsPanelProps) {
  const notify = useNotify();
  const { upload } = useAssetMutations(props.mode === 'immediate' ? props.spaceId : '');
  const fileRef = useRef<HTMLInputElement>(null);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());
  const deferred = props.mode === 'deferred';
  const pending = deferred ? props.pending : null;
  // Tên đã chọn tệp nhưng nay đã có trong không gian (vd. vừa tải ở tab khác) không còn trong
  // `missing`: vẫn hiện trong danh sách chờ để người dùng thấy và bỏ được.
  const names = deferred
    ? [...new Set([...props.missing, ...(pending ? pending.keys() : [])])]
    : props.missing;
  const stillMissing = props.missing.filter((n) => !pending?.has(n)).length;

  const setBusyName = (name: string, on: boolean) =>
    setBusy((prev) => {
      const next = new Set(prev);
      if (on) next.add(name);
      else next.delete(name);
      return next;
    });

  const onFile = async (name: string, file: File) => {
    setBusyName(name, true);
    try {
      const prepared = await prepareAsset(file, { taken: [], allowPdf: !deferred });
      if (props.mode === 'deferred') {
        props.onPick(name, prepared);
      } else {
        await upload.mutateAsync({ file: prepared.blob, name, itemId: props.itemId });
        notify.success(t('lessonAdmin.image.uploaded', { name }));
      }
    } catch (err) {
      notify.error(t('lessonAdmin.image.failed', { name, reason: errorMessage(err) }));
    } finally {
      setBusyName(name, false);
    }
  };

  const pick = (name: string) => {
    setPickFor(name);
    fileRef.current?.click();
  };

  return (
    <>
      {stillMissing > 0 && (
        <p className="text-sm text-muted">
          {deferred
            ? t('quizMedia.wizard.missing', { count: formatCount(stillMissing) })
            : t('importLesson.assets.missing', { count: formatCount(stillMissing) })}
        </p>
      )}
      <ul
        className="flex flex-col gap-2"
        aria-label={t(deferred ? 'quizMedia.wizard.title' : 'importLesson.assets.title')}
      >
        {names.map((name) => {
          const valid = isValidAssetName(name);
          const chosen = pending?.get(name);
          const takenByOther = !chosen && (props.takenAssetNames?.has(name) ?? false);
          return (
            <li
              key={name}
              className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 sm:flex-row sm:items-center"
              data-asset-row={name}
            >
              {chosen?.url && chosen.mime.startsWith('image/') && (
                <img
                  src={chosen.url}
                  alt=""
                  className="h-12 w-16 shrink-0 rounded border border-border object-contain"
                />
              )}
              <span className="min-w-0 flex-1 truncate font-mono text-sm text-text">{name}</span>
              {takenByOther ? (
                <Badge tone="warning">
                  {t(
                    deferred ? 'quizMedia.wizard.takenByOther' : 'importLesson.assets.takenByOther',
                  )}
                </Badge>
              ) : !valid ? (
                <Badge tone="danger">
                  {t(deferred ? 'quizMedia.wizard.badName' : 'importLesson.assets.badName')}
                </Badge>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {chosen && <Badge tone="accent">{t('quizMedia.wizard.pending')}</Badge>}
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<ImageUp className="size-4" aria-hidden="true" />}
                    loading={busy.has(name)}
                    onClick={() => pick(name)}
                  >
                    {t(
                      !deferred
                        ? 'importLesson.assets.upload'
                        : chosen
                          ? 'quizMedia.wizard.replace'
                          : 'quizMedia.wizard.pick',
                    )}
                    <span className="sr-only">{` “${name}”`}</span>
                  </Button>
                  {chosen && props.mode === 'deferred' && (
                    <IconButton
                      size="sm"
                      label={t('quizMedia.wizard.remove', { name })}
                      icon={<X className="size-4" aria-hidden="true" />}
                      onClick={() => props.onRemove(name)}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {deferred && pending && pending.size > 0 && (
        <p className="text-sm text-muted">{t('quizMedia.wizard.memoryOnly')}</p>
      )}
      <p className="text-sm text-muted">
        {t(deferred ? 'quizMedia.wizard.optional' : 'importLesson.assets.optional')}
      </p>
      <input
        ref={fileRef}
        type="file"
        accept={deferred ? ACCEPT.replace(',application/pdf', '') : ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="missing-asset-file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file && pickFor) void onFile(pickFor, file);
          setPickFor(null);
        }}
      />
    </>
  );
}
