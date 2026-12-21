import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BodyEditor } from './BodyEditor';

function clipboard(data: Record<string, string>, files: File[]) {
  return {
    getData: (type: string) => data[type] ?? '',
    files,
    items: [],
    types: [...Object.keys(data), ...(files.length > 0 ? ['Files'] : [])],
  };
}

function renderEditor() {
  const onFiles = vi.fn<(files: File[]) => void>();
  render(
    <BodyEditor
      value=""
      onChange={() => {}}
      textareaRef={createRef<HTMLTextAreaElement>()}
      onFiles={onFiles}
      uploading={[]}
    />,
  );
  return { onFiles, textarea: screen.getByLabelText('Thân bài (Markdown)') };
}

function paste(target: HTMLElement, data: ReturnType<typeof clipboard>) {
  const event = createEvent.paste(target, { clipboardData: data });
  fireEvent(target, event);
  return event;
}

describe('BodyEditor · dán', () => {
  const png = () => new File([new Uint8Array([1, 2, 3])], 'image.png', { type: 'image/png' });

  it('chỉ có ảnh (kể cả kèm text/html như "Sao chép ảnh") → nhận ảnh', () => {
    const { onFiles, textarea } = renderEditor();
    const event = paste(textarea, clipboard({ 'text/html': '<img src="x">' }, [png()]));
    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('chép từ Word / Excel: có chữ kèm ảnh chụp vùng chọn → dán chữ, bỏ ảnh', () => {
    const { onFiles, textarea } = renderEditor();
    const event = paste(
      textarea,
      clipboard({ 'text/plain': 'Đoạn văn', 'text/html': '<p>Đoạn văn</p>' }, [png()]),
    );
    expect(onFiles).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});
