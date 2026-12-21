import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { TemplateId } from '../../../ai';
import { ToastProvider } from '../../../components/ui';
import {
  templateParamConflict,
  useTemplateParam,
  type TemplateParamDraft,
} from './useTemplateParam';

const EMPTY: TemplateParamDraft = { templateId: null, batches: [] };

function setup(url: string, draft: TemplateParamDraft = EMPTY) {
  const apply = vi.fn<(id: TemplateId) => void>();
  function Probe() {
    useTemplateParam(draft, apply);
    return null;
  }
  const router = createMemoryRouter([{ path: '/admin/import', element: <Probe /> }], {
    initialEntries: [url],
  });
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
  return { apply, router };
}

describe('useTemplateParam', () => {
  it('chọn mẫu wizard rồi bỏ ?template=, giữ tham số khác', async () => {
    const { apply, router } = setup('/admin/import?template=quiz-solve&step=paste&space=sp1');
    await waitFor(() => expect(router.state.location.search).toBe('?step=paste&space=sp1'));
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith('quiz-solve');
  });

  it('id lạ hoặc mẫu không thuộc wizard (SVAF / PDF): chỉ bỏ tham số', async () => {
    for (const id of ['nope', 'pdf-exam-key', 'pdf-document']) {
      const { apply, router } = setup(`/admin/import?template=${id}&step=paste`);
      await waitFor(() => expect(router.state.location.search).toBe('?step=paste'));
      expect(apply).not.toHaveBeenCalled();
    }
  });

  it('không có tham số: không làm gì', () => {
    const { apply, router } = setup('/admin/import?step=paste');
    expect(apply).not.toHaveBeenCalled();
    expect(router.state.location.search).toBe('?step=paste');
  });

  it('bản nháp cùng mẫu đã có lô: vẫn mở bước Dán (dán thêm lô như trước)', async () => {
    const draft = { templateId: 'quiz-solve', batches: [{}] } as const;
    const { apply, router } = setup('/admin/import?template=quiz-solve&step=paste', draft);
    await waitFor(() => expect(router.state.location.search).toBe('?step=paste'));
    expect(apply).toHaveBeenCalledWith('quiz-solve');
  });

  it('bản nháp cũ còn lô của mẫu khác: không đổi mẫu, về bước 1 và báo', async () => {
    const draft = { templateId: 'quiz-extract', batches: [{}, {}] } as const;
    const { apply, router } = setup(
      '/admin/import?template=lesson-convert&step=paste&space=sp1',
      draft,
    );
    await waitFor(() => expect(router.state.location.search).toBe('?space=sp1'));
    expect(apply).not.toHaveBeenCalled();
    expect(await screen.findByText(/Trình nhập còn bản nháp cũ \(2 lô đã dán\)/)).toBeVisible();
  });
});

describe('templateParamConflict', () => {
  it('chỉ khi đã có lô và mẫu khác (kể cả dán thẳng không chọn mẫu)', () => {
    expect(templateParamConflict(EMPTY, 'quiz-solve')).toBe(false);
    expect(templateParamConflict({ templateId: 'quiz-extract', batches: [] }, 'quiz-solve')).toBe(
      false,
    );
    expect(templateParamConflict({ templateId: 'quiz-solve', batches: [1] }, 'quiz-solve')).toBe(
      false,
    );
    expect(templateParamConflict({ templateId: 'quiz-extract', batches: [1] }, 'quiz-solve')).toBe(
      true,
    );
    expect(templateParamConflict({ templateId: null, batches: [1] }, 'lesson-convert')).toBe(true);
  });
});
