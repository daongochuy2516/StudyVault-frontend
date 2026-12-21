import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { unzipSync, strFromU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PromptOverride } from '../../../ai';
import { ToastProvider } from '../../../components/ui';
import { SkillDownload } from './SkillDownload';

const m = vi.hoisted(() => ({ overrides: [] as PromptOverride[] }));

vi.mock('../../../api/prompts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/prompts')>();
  return {
    ...actual,
    usePromptOverrides: () => ({ data: m.overrides, isPending: false, fetchStatus: 'idle' }),
  };
});

let blobs: Blob[] = [];
const realCreate = URL.createObjectURL;
const realRevoke = URL.revokeObjectURL;

beforeEach(() => {
  blobs = [];
  m.overrides = [];
  URL.createObjectURL = vi.fn<(b: Blob) => string>((b) => {
    blobs.push(b);
    return 'blob:x';
  });
  URL.revokeObjectURL = vi.fn<(url: string) => void>();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
});

afterEach(() => {
  URL.createObjectURL = realCreate;
  URL.revokeObjectURL = realRevoke;
  vi.restoreAllMocks();
});

describe('SkillDownload', () => {
  it('tải zip skill có bản mẫu admin đã sửa', async () => {
    m.overrides = [
      { templateId: 'quiz-solve', body: 'GIẢI ĐỀ BẢN SỬA {{SPEC_SVQF}}', basedOnVersion: 9 },
    ];
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <SkillDownload />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Tải Claude Skill (.zip)' }));
    await waitFor(() => expect(blobs).toHaveLength(1));
    expect(blobs[0]!.type).toBe('application/zip');
    const files = unzipSync(new Uint8Array(await blobs[0]!.arrayBuffer()));
    expect(Object.keys(files)).toContain('studyvault-import/SKILL.md');
    expect(strFromU8(files['studyvault-import/templates/quiz-solve.md']!)).toContain(
      'GIẢI ĐỀ BẢN SỬA',
    );
  });
});
