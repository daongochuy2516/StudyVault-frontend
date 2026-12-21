import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { t } from '../../i18n/t';
import { Button } from './Button';
import { Modal } from './Modal';
import { TextField } from './TextField';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /**
   * Thao tác không hoàn tác được: người dùng phải gõ đúng chuỗi này (thường là tên đối tượng)
   * thì nút xác nhận mới bật.
   */
  requireText?: string;
  /**
   * Trả Promise thì hộp thoại hiện trạng thái chờ; resolve → đóng, reject → giữ mở để người
   * dùng thử lại. Báo lỗi (toast) là việc của nơi gọi, thường trong onError của mutation.
   */
  onConfirm: () => void | Promise<unknown>;
}

export function ConfirmDialog({
  open,
  onClose,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  requireText,
  onConfirm,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('');
  const [pending, setPending] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // Mỗi lần mở lại bắt đầu sạch: không để chữ đã gõ lần trước mở sẵn nút xoá.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTyped('');
      setPending(false);
    }
  }

  const canConfirm = !pending && (requireText === undefined || typed === requireText);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canConfirm) return;
    try {
      const result = onConfirm();
      if (result instanceof Promise) {
        setPending(true);
        await result;
      }
      onClose();
    } catch {
      // Cố ý nuốt lỗi: hộp thoại giữ nguyên để thử lại; nơi gọi đã báo lỗi qua useNotify.
    } finally {
      setPending(false);
    }
  }

  const formId = useId();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      dismissible={!pending}
      // Mặc định focus vào nút Huỷ: Enter vô tình không kích hoạt thao tác nguy hiểm.
      initialFocusRef={requireText === undefined ? cancelRef : undefined}
      footer={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onClose} disabled={pending}>
            {cancelLabel ?? t('ui.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={danger ? 'danger' : 'primary'}
            disabled={!canConfirm}
            loading={pending}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="text-sm text-muted">{message}</div>
        {requireText !== undefined && (
          <TextField
            label={t('ui.confirm.typeToConfirm', { text: requireText })}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            disabled={pending}
          />
        )}
      </form>
    </Modal>
  );
}
