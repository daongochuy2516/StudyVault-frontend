import { ImagePlus, ImageUp } from 'lucide-react';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { findAssetBySha256, useAssetMutations, type Asset } from '../../../api/assets';
import { sha256Hex } from '../../../api/content';
import { errorMessage } from '../../../api/errors';
import { assetRefs, explanationOnlyAssetRefs, quizAssetRefs } from '../../../formats/warnings';
import { useMarkdownAssets } from '../../../components/markdown/assets';
import { Badge, Button, IconButton, Modal, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { QuizQuestion } from '../../quiz/types';
import { prepareAsset } from '../lesson/imageUpload';

/*
  Chèn ảnh `asset:` vào đề / phương án / lời giải trong trình soạn quiz (batch E, D-52). Trang soạn
  bọc <EditorAssetsProvider>; QuestionEditor đọc context và đưa cho từng ô. Ảnh tải lên luôn thuộc
  riêng quiz (`{space}/{item}/`, item-scoped): xoá quiz là xoá ảnh, và ảnh lời giải của quiz kín chỉ
  mở cho người đã nộp bài (024 quiz_asset_allowed). Ảnh dùng chung (`_shared/`) ai vào được không gian
  cũng đọc được, nên lời giải của quiz kín không được chọn ảnh dùng chung (W_SHARED_EXPLANATION_ASSET).
*/

export interface EditorAssetContext {
  spaceId: string;
  /** Quiz đang soạn: ảnh mới tải lên thuộc riêng quiz này. */
  itemId: string;
  /** Ảnh quiz dùng được: dùng chung + riêng của quiz (assetsUsableBy). undefined = đang tải. */
  assets: readonly Asset[] | undefined;
  /** Mọi tên đã có trong không gian (tên là duy nhất theo không gian): không đặt trùng. */
  takenNames: readonly string[];
  /** Quiz kín (không cho luyện tập): lời giải chỉ chèn ảnh riêng của quiz. */
  secret: boolean;
  /**
   * Ảnh riêng của quiz mà chỉ lời giải (không đề / phương án nào của quiz) gọi tới. Server mở ảnh của
   * quiz kín theo TÊN (024 quiz_asset_allowed: tên có ở đề / phương án của bất kỳ câu nào là ai xem
   * được quiz cũng đọc được), nên chèn ảnh này vào đề / phương án là lộ ảnh lời giải: không cho chọn.
   */
  explanationOnly?: ReadonlySet<string>;
}

export type AssetPart = 'stem' | 'option' | 'explanation';

const EditorAssetsContext = createContext<EditorAssetContext | null>(null);

export function EditorAssetsProvider({
  value,
  children,
}: {
  value: EditorAssetContext | null;
  children: ReactNode;
}) {
  return <EditorAssetsContext value={value}>{children}</EditorAssetsContext>;
}

/** null = không ở trang soạn quiz (vd. sửa câu trong wizard nhập): không có nút chèn ảnh. */
export function useEditorAssets(): EditorAssetContext | null {
  return useContext(EditorAssetsContext);
}

/**
 * Ảnh chọn được cho một ô: chỉ ảnh. Quiz kín: lời giải bỏ ảnh dùng chung (ai vào được không gian cũng
 * xem được); đề / phương án bỏ ảnh riêng chỉ lời giải dùng (chèn vào đề là mở khoá ảnh đó, xem trên).
 */
export function pickableAssets(
  context: Pick<EditorAssetContext, 'assets' | 'secret' | 'explanationOnly'>,
  part: AssetPart,
): Asset[] {
  return (context.assets ?? []).filter((a) => {
    if (!a.mime.startsWith('image/')) return false;
    if (!context.secret) return true;
    if (part === 'explanation') return a.item_id !== null;
    return !(a.item_id !== null && context.explanationOnly?.has(a.name));
  });
}

/**
 * W_SHARED_EXPLANATION_ASSET trong trình soạn: quiz kín mà lời giải gọi ảnh DÙNG CHUNG (không có ở đề /
 * phương án của chính câu đó) thì ảnh đó xem được trước khi nộp bài. Trả tên các ảnh như vậy.
 */
export function sharedExplanationAssets(
  context: Pick<EditorAssetContext, 'assets' | 'secret'> | null,
  q: { stem: string; options: readonly string[]; explanation: string },
): string[] {
  if (!context?.secret || !context.assets) return [];
  const shared = new Set(context.assets.filter((a) => a.item_id === null).map((a) => a.name));
  return explanationOnlyAssetRefs({
    stem_md: q.stem,
    options: q.options.map((md, i) => ({ id: String(i), md })),
    explanation_md: q.explanation,
  }).filter((n) => shared.has(n));
}

/**
 * Tên ảnh chỉ lời giải của quiz gọi tới (không đề / phương án nào của quiz có): server khoá ảnh của
 * quiz kín theo tên trên cả quiz (024 quiz_asset_allowed), nên ô đề / phương án không được chọn chúng.
 */
export function explanationOnlyNames(
  questions: readonly Pick<QuizQuestion, 'stem_md' | 'options' | 'explanation_md'>[],
): ReadonlySet<string> {
  const visible = new Set<string>();
  const explained = new Set<string>();
  for (const q of questions) {
    for (const n of quizAssetRefs(q)) visible.add(n);
    for (const n of assetRefs(q.explanation_md ?? '')) explained.add(n);
  }
  return new Set([...explained].filter((n) => !visible.has(n)));
}

export interface TextRange {
  start: number;
  end: number;
}

export interface InsertImageButtonProps {
  context: EditorAssetContext;
  part: AssetPart;
  /** Tên ô (đọc kèm cho trình đọc màn hình, nhãn của nút biểu tượng). */
  fieldLabel: string;
  /** Vùng chọn hiện tại của ô (đọc lúc bấm nút, trước khi hộp thoại lấy focus). */
  getSelection: () => TextRange;
  /** Chèn `![](asset:name)` tại vùng chọn đã lưu. */
  onInsert: (name: string, selection: TextRange) => void;
  /** 'button' = nút có chữ (thanh công cụ ô Markdown); 'icon' = nút biểu tượng (dòng phương án). */
  variant?: 'button' | 'icon';
  disabled?: boolean;
}

export function InsertImageButton({
  context,
  part,
  fieldLabel,
  getSelection,
  onInsert,
  variant = 'button',
  disabled,
}: InsertImageButtonProps) {
  const notify = useNotify();
  const { upload } = useAssetMutations(context.spaceId);
  const { resolve } = useMarkdownAssets();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const selection = useRef<TextRange>({ start: 0, end: 0 });
  const fileRef = useRef<HTMLInputElement>(null);

  const pickable = pickableAssets(context, part);
  const hideShared = context.secret && part === 'explanation';

  const start = () => {
    selection.current = getSelection();
    setOpen(true);
  };

  const insert = (name: string) => {
    onInsert(name, selection.current);
    setOpen(false);
  };

  const onFile = async (file: File) => {
    const label = file.name || t('quizMedia.insert.unnamed');
    setBusy(true);
    try {
      const prepared = await prepareAsset(file, { taken: context.takenNames });
      const sha = await sha256Hex(prepared.blob);
      // Cùng nội dung đã có (ảnh chọn được cho ô này): dùng lại, không tải lần nữa.
      const existing = findAssetBySha256(pickable, sha);
      if (existing) {
        insert(existing.name);
        notify.success(t('quizMedia.insert.reused', { name: existing.name }));
        return;
      }
      const asset = await upload.mutateAsync({
        itemId: context.itemId,
        file: prepared.blob,
        name: prepared.name,
        sha256: sha,
      });
      insert(asset.name);
      notify.success(t('quizMedia.insert.uploaded', { name: asset.name }));
    } catch (err) {
      notify.error(t('quizMedia.insert.failed', { name: label, reason: errorMessage(err) }));
    } finally {
      setBusy(false);
    }
  };

  const trigger =
    variant === 'icon' ? (
      <IconButton
        size="sm"
        label={t('quizMedia.insert.buttonFor', { field: fieldLabel })}
        icon={<ImagePlus className="size-4" aria-hidden="true" />}
        onClick={start}
        disabled={disabled}
      />
    ) : (
      <Button
        variant="ghost"
        size="sm"
        icon={<ImagePlus className="size-4" aria-hidden="true" />}
        onClick={start}
        disabled={disabled}
      >
        {t('quizMedia.insert.button')}
        <span className="sr-only">{` · ${fieldLabel}`}</span>
      </Button>
    );

  return (
    <>
      {trigger}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        dismissible={!busy}
        title={t('quizMedia.insert.title')}
        description={t('quizMedia.insert.description')}
        footer={
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              {t('admin.action.cancel')}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <Button
            variant="primary"
            className="w-full sm:w-fit"
            icon={<ImageUp className="size-4" aria-hidden="true" />}
            loading={busy}
            onClick={() => fileRef.current?.click()}
          >
            {t('quizMedia.insert.upload')}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="insert-image-file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void onFile(file);
            }}
          />
          {hideShared && <p className="text-sm text-warning">{t('quizMedia.insert.secretHint')}</p>}
          <section className="flex flex-col gap-2" aria-label={t('quizMedia.insert.existing')}>
            <p className="text-sm font-medium text-text">{t('quizMedia.insert.existing')}</p>
            {context.assets === undefined ? (
              <p className="text-sm text-muted" role="status">
                {t('quizMedia.insert.loading')}
              </p>
            ) : pickable.length === 0 ? (
              <p className="text-sm text-muted">{t('quizMedia.insert.none')}</p>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {pickable.map((a) => {
                  const url = resolve?.(a.name);
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={t('quizMedia.insert.pick', { name: a.name })}
                        onClick={() => {
                          insert(a.name);
                          notify.success(t('quizMedia.insert.inserted', { name: a.name }));
                        }}
                        className="flex min-h-11 w-full flex-col gap-1.5 rounded-lg border border-border bg-surface p-2 text-left transition-colors hover:bg-surface-2 disabled:opacity-50"
                      >
                        <span className="flex h-20 items-center justify-center overflow-hidden rounded bg-surface-2">
                          {url ? (
                            <img
                              src={url}
                              alt=""
                              loading="lazy"
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <ImagePlus className="size-5 text-muted" aria-hidden="true" />
                          )}
                        </span>
                        <span className="min-w-0 truncate font-mono text-xs text-text">
                          {a.name}
                        </span>
                        <Badge tone={a.item_id ? 'accent' : 'neutral'} className="w-fit">
                          {t(a.item_id ? 'quizMedia.insert.own' : 'quizMedia.insert.shared')}
                        </Badge>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </Modal>
    </>
  );
}
