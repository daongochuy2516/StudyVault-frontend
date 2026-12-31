import { Ban, Check, ImageOff, ImagePlus, Trash2 } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { ApiError, errorMessage } from '../../api/errors';
import {
  useWallpaperFilesBusy,
  useWallpaperImage,
  useWallpaperMutations,
  useWallpaperPrefs,
  useWallpaperState,
  WALLPAPER_MAX,
  type Wallpaper,
  type WallpaperState,
} from '../../api/wallpapers';
import { useAuth } from '../../auth/AuthContext';
import {
  ConfirmDialog,
  cx,
  IconButton,
  LoadError,
  Modal,
  Spinner,
  useNotify,
} from '../../components/ui';
import { t } from '../../i18n/t';
import {
  removeGuestImage,
  saveGuestImage,
  updateGuestPrefs,
  useGuestWallpaper,
} from './guestStore';
import { BLUR, cleanLook, COVER, type WallpaperLook } from './look';
import { prepareForAccount, prepareForGuest } from './prepare';
import { blobUrl, wallpaperUid } from './useWallpaper';
import { WallpaperArt } from './WallpaperArt';

/** Hộp thoại hình nền: thành viên có 5 ô trong tài khoản, khách có một ảnh trong trình duyệt. */
export function WallpaperDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const uid = wallpaperUid(useAuth());
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={t('wallpaper.title')}
      description={t(uid === null ? 'wallpaper.guestNote' : 'wallpaper.accountNote', {
        max: WALLPAPER_MAX,
      })}
    >
      {uid === null ? <GuestPanel /> : <AccountPanel key={uid} uid={uid} />}
    </Modal>
  );
}

// ---- Thành viên -----------------------------------------------------------------------------

function AccountPanel({ uid }: { uid: string }) {
  const { status, isAccount, refreshProfile } = useAuth();
  const state = useWallpaperState(uid, isAccount);
  if (state.data) return <AccountChoices uid={uid} state={state.data} />;
  if (state.isError)
    return (
      <LoadError
        message={errorMessage(state.error)}
        retrying={state.isFetching}
        onRetry={() => void state.refetch()}
      />
    );
  // Chưa tải được hồ sơ (mất mạng) thì truy vấn trên không chạy: báo thay vì xoay mãi.
  if (status === 'ready' && !isAccount)
    return (
      <LoadError
        message={errorMessage(new ApiError('network'))}
        onRetry={() => void refreshProfile()}
      />
    );
  return (
    <div className="flex justify-center py-10">
      <Spinner />
    </div>
  );
}

function AccountChoices({ uid, state }: { uid: string; state: WallpaperState }) {
  const notify = useNotify();
  const fail = (error: unknown) => notify.error(errorMessage(error));
  const { add, remove } = useWallpaperMutations(uid);
  const prefs = useWallpaperPrefs(uid, fail);
  const [stage, setStage] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Wallpaper | null>(null);

  const active = state.wallpapers.find((w) => w.id === state.active_id);
  const activeImage = useWallpaperImage(uid, active);
  const activeUrl = active ? blobUrl(activeImage.data) : null;
  // Gồm cả ảnh đang tải lên dở từ lần mở hộp thoại trước.
  const busy = useWallpaperFilesBusy(uid) || stage !== null;
  const full = state.wallpapers.length >= WALLPAPER_MAX;

  async function onPick(file: File) {
    setStage(t('wallpaper.preparing'));
    try {
      const blob = await prepareForAccount(file);
      prefs.flush();
      await add.mutateAsync({
        blob,
        onProgress: (f) => setStage(t('wallpaper.uploading', { pct: Math.round(f * 100) })),
      });
    } catch (error) {
      fail(error);
    } finally {
      setStage(null);
    }
  }

  return (
    <>
      <Choices>
        <NoneTile
          selected={!active}
          disabled={busy}
          onSelect={() => prefs.change({ active_id: null })}
        />
        {state.wallpapers.map((w) => (
          <AccountTile
            key={w.id}
            uid={uid}
            wallpaper={w}
            selected={w.id === state.active_id}
            disabled={busy}
            onSelect={() => prefs.change({ active_id: w.id })}
            onRemove={() => setRemoving(w)}
          />
        ))}
        {!full && (
          <AddTile
            label={t('wallpaper.add', { count: state.wallpapers.length, max: WALLPAPER_MAX })}
            stage={stage ?? (busy && !remove.isPending ? t('wallpaper.preparing') : null)}
            disabled={busy}
            onPick={(file) => void onPick(file)}
          />
        )}
      </Choices>
      {full && (
        <p className="mt-2 text-sm text-muted">{t('wallpaper.full', { max: WALLPAPER_MAX })}</p>
      )}
      {active && (
        <LookControls
          url={activeUrl}
          look={cleanLook(state)}
          disabled={busy}
          onChange={prefs.change}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={t('wallpaper.removeTitle')}
        message={t('wallpaper.removeBody')}
        confirmLabel={t('wallpaper.removeConfirm')}
        danger
        onConfirm={async () => {
          if (!removing) return;
          prefs.flush();
          try {
            await remove.mutateAsync(removing);
          } catch (error) {
            fail(error);
            throw error;
          }
        }}
      />
    </>
  );
}

function AccountTile({
  uid,
  wallpaper,
  ...rest
}: {
  uid: string;
  wallpaper: Wallpaper;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const image = useWallpaperImage(uid, wallpaper);
  return (
    <ImageTile
      {...rest}
      name={t('wallpaper.image', { n: wallpaper.slot })}
      url={blobUrl(image.data)}
      failed={image.isError}
    />
  );
}

// ---- Khách ----------------------------------------------------------------------------------

function GuestPanel() {
  const guest = useGuestWallpaper();
  const notify = useNotify();
  const [stage, setStage] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const selected = guest.image !== null && guest.active;

  const change = (patch: Parameters<typeof updateGuestPrefs>[0]) => {
    try {
      updateGuestPrefs(patch);
    } catch (error) {
      notify.error(errorMessage(error));
    }
  };

  async function onPick(file: File) {
    setStage(t('wallpaper.preparing'));
    try {
      saveGuestImage(await prepareForGuest(file));
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setStage(null);
    }
  }

  return (
    <>
      <Choices>
        <NoneTile
          selected={!selected}
          disabled={stage !== null}
          onSelect={() => change({ active: false })}
        />
        {guest.image && (
          <ImageTile
            name={t('wallpaper.guestImage')}
            url={guest.image}
            selected={selected}
            disabled={stage !== null}
            onSelect={() => change({ active: true })}
            onRemove={() => setRemoving(true)}
          />
        )}
        <AddTile
          label={t(guest.image ? 'wallpaper.replaceGuest' : 'wallpaper.addGuest')}
          stage={stage}
          disabled={stage !== null}
          onPick={(file) => void onPick(file)}
        />
      </Choices>
      {selected && (
        <LookControls url={guest.image} look={guest} disabled={stage !== null} onChange={change} />
      )}
      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        title={t('wallpaper.removeTitle')}
        message={t('wallpaper.removeGuestBody')}
        confirmLabel={t('wallpaper.removeConfirm')}
        danger
        onConfirm={removeGuestImage}
      />
    </>
  );
}

// ---- Ô chọn ---------------------------------------------------------------------------------

function Choices({ children }: { children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={t('wallpaper.choices')}
      className="grid grid-cols-2 gap-3 sm:grid-cols-3"
    >
      {children}
    </div>
  );
}

const tileClass =
  'relative flex aspect-video w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-lg border bg-surface-2 text-sm text-muted transition-colors disabled:cursor-not-allowed disabled:opacity-60';

function selectable(selected: boolean) {
  return selected ? 'border-accent ring-2 ring-accent' : 'border-border hover:border-muted';
}

function SelectedMark() {
  return (
    <span className="absolute bottom-1.5 left-1.5 flex size-6 items-center justify-center rounded-full bg-accent text-accent-fg">
      <Check className="size-4" aria-hidden="true" />
    </span>
  );
}

function NoneTile({
  selected,
  disabled,
  onSelect,
}: {
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cx(tileClass, selectable(selected))}
    >
      <Ban className="size-5" aria-hidden="true" />
      {t('wallpaper.none')}
      {selected && <SelectedMark />}
    </button>
  );
}

function ImageTile({
  name,
  url,
  failed = false,
  selected,
  disabled,
  onSelect,
  onRemove,
}: {
  name: string;
  url: string | null;
  failed?: boolean;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        aria-pressed={selected}
        aria-label={name}
        disabled={disabled}
        onClick={onSelect}
        className={cx(tileClass, selectable(selected))}
      >
        {url ? (
          <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
        ) : failed ? (
          <>
            <ImageOff className="size-5" aria-hidden="true" />
            {t('wallpaper.imageMissing')}
          </>
        ) : (
          <Spinner size="sm" />
        )}
        {selected && <SelectedMark />}
      </button>
      <IconButton
        label={t('wallpaper.remove', { name })}
        icon={<Trash2 className="size-4" aria-hidden="true" />}
        variant="secondary"
        size="sm"
        disabled={disabled}
        onClick={onRemove}
        className="absolute right-1.5 top-1.5"
      />
    </div>
  );
}

function AddTile({
  label,
  stage,
  disabled,
  onPick,
}: {
  label: string;
  /** Đang xử lý / tải lên: thay nhãn của ô. */
  stage: string | null;
  disabled: boolean;
  onPick: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Xoá giá trị để chọn lại đúng file đó vẫn kích hoạt onChange.
    event.target.value = '';
    if (file) onPick(file);
  }
  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onChange}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className={cx(tileClass, 'border-dashed border-border hover:border-muted hover:text-text')}
      >
        {stage === null ? (
          <ImagePlus className="size-5" aria-hidden="true" />
        ) : (
          <Spinner size="sm" />
        )}
        <span aria-live="polite" className="px-2 text-center">
          {stage ?? label}
        </span>
      </button>
    </div>
  );
}

// ---- Độ phủ, độ mờ --------------------------------------------------------------------------

function LookControls({
  url,
  look,
  disabled,
  onChange,
}: {
  url: string | null;
  look: WallpaperLook;
  disabled: boolean;
  onChange: (patch: Partial<WallpaperLook>) => void;
}) {
  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2">
      <div
        role="img"
        aria-label={t('wallpaper.preview')}
        className="relative aspect-video overflow-hidden rounded-lg border border-border bg-bg"
      >
        {url && <WallpaperArt url={url} cover={look.cover} blur={look.blur} scale={0.3} />}
        <div className="absolute inset-0 flex flex-col justify-center gap-1 p-4">
          <span className="font-semibold text-text">{t('wallpaper.preview')}</span>
          <span className="text-sm text-text">{t('wallpaper.previewText')}</span>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <Slider
          label={t('wallpaper.cover')}
          hint={t('wallpaper.coverHint')}
          value={look.cover}
          unit="%"
          range={COVER}
          disabled={disabled}
          onChange={(cover) => onChange({ cover })}
        />
        <Slider
          label={t('wallpaper.blur')}
          value={look.blur}
          unit="px"
          range={BLUR}
          disabled={disabled}
          onChange={(blur) => onChange({ blur })}
        />
      </div>
    </div>
  );
}

function Slider({
  label,
  hint,
  value,
  unit,
  range,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  unit: string;
  range: { min: number; max: number; step: number };
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <label htmlFor={id} className="font-medium text-text">
          {label}
        </label>
        <span className="tabular-nums text-muted">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        disabled={disabled}
        aria-valuetext={`${value}${unit}`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(Number(event.target.value))}
        className="block h-11 w-full accent-accent disabled:opacity-50 sm:h-8"
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
