import { describe, expect, it, vi } from 'vitest';
import type { ImportPayload } from '../../quiz/types';
import type { WizardTarget } from '../import/draft';
import { paperSettingsPatch, runPaperSave, type PaperSaveDeps } from './paperSave';

const payload: ImportPayload = { title: 'Đề', language: 'vi', sections: [] };
const file = new File(['%PDF'], 'de.pdf', { type: 'application/pdf' });
const source = { via: 'ai-paste' as const, template: 'pdf-exam-key', templateVersion: 1 };

const newTarget: WizardTarget = {
  kind: 'new',
  spaceId: 'sp1',
  itemId: null,
  title: ' Đề thi thử ',
  slug: 'de-thi-thu',
};
const existingTarget: WizardTarget = {
  kind: 'existing',
  spaceId: 'sp1',
  itemId: 'q1',
  title: '',
  slug: '',
};

function fakeDeps(calls: string[], fail?: 'upload' | 'import') {
  const deps: PaperSaveDeps = {
    createItem: vi.fn<PaperSaveDeps['createItem']>(async (v) => {
      calls.push(`create:${v.spaceId}:${v.title}:${v.slug}`);
      return 'new1';
    }),
    saveSettings: vi.fn<PaperSaveDeps['saveSettings']>(async (v) => {
      calls.push(`settings:${v.itemId}:${JSON.stringify(v.patch)}`);
    }),
    uploadPaper: vi.fn<PaperSaveDeps['uploadPaper']>(async (v) => {
      calls.push(`upload:${v.itemId}:${v.spaceId}:${v.pageCount}`);
      if (fail === 'upload') throw new Error('network');
    }),
    importKey: vi.fn<PaperSaveDeps['importKey']>(async (v) => {
      calls.push(`import:${v.itemId}:${v.mode}:${v.source.template}`);
      if (fail === 'import') throw new Error('number_conflict');
      return { inserted: 3, updated: 0, deleted: 0, run_id: 'run1' };
    }),
  };
  return deps;
}

describe('runPaperSave', () => {
  it('quiz mới: tạo mục → chỉ thi (trước khi có đáp án) → tải file đề → nhập replace_all', async () => {
    const calls: string[] = [];
    const stages: string[] = [];
    const onItemCreated = vi.fn<(itemId: string, spaceId: string) => void>();
    const res = await runPaperSave(
      fakeDeps(calls),
      { target: newTarget, payload, file, pageCount: 4, guestsAllowed: false, source },
      { onStage: (s) => stages.push(s), onItemCreated },
    );
    expect(calls).toEqual([
      'create:sp1:Đề thi thử:de-thi-thu',
      'settings:new1:{"modes":["exam"],"examAccountsOnly":null}',
      'upload:new1:sp1:4',
      'import:new1:replace_all:pdf-exam-key',
    ]);
    expect(stages).toEqual(['create', 'settings', 'upload', 'import']);
    expect(onItemCreated).toHaveBeenCalledWith('new1', 'sp1');
    expect(res).toEqual({
      itemId: 'new1',
      spaceId: 'sp1',
      inserted: 3,
      updated: 0,
      deleted: 0,
      runId: 'run1',
    });
  });

  it('quiz có sẵn: vẫn ghi cài đặt trước, không tạo mục', async () => {
    const calls: string[] = [];
    await runPaperSave(fakeDeps(calls), {
      target: existingTarget,
      payload,
      file,
      pageCount: 2,
      guestsAllowed: true,
      source,
    });
    expect(calls).toEqual([
      'settings:q1:{"modes":["exam"],"examAccountsOnly":false}',
      'upload:q1:sp1:2',
      'import:q1:replace_all:pdf-exam-key',
    ]);
  });

  it('lỗi lúc tải file: chưa nhập đáp án', async () => {
    const calls: string[] = [];
    await expect(
      runPaperSave(fakeDeps(calls, 'upload'), {
        target: existingTarget,
        payload,
        file,
        pageCount: 2,
        guestsAllowed: false,
        source,
      }),
    ).rejects.toThrow('network');
    expect(calls.some((c) => c.startsWith('import'))).toBe(false);
  });

  it('thử lại sau lỗi nhập: không tải lại cùng file lên cùng mục', async () => {
    const calls: string[] = [];
    let uploaded: { itemId: string; file: File } | null = null;
    const input = {
      target: existingTarget,
      payload,
      file,
      pageCount: 2,
      guestsAllowed: false,
      source,
    };
    await expect(
      runPaperSave(fakeDeps(calls, 'import'), input, {
        onUploaded: (itemId, f) => {
          uploaded = { itemId, file: f };
        },
      }),
    ).rejects.toThrow('number_conflict');
    expect(uploaded).toEqual({ itemId: 'q1', file });
    calls.length = 0;
    await runPaperSave(fakeDeps(calls), { ...input, uploaded });
    expect(calls).toEqual([
      'settings:q1:{"modes":["exam"],"examAccountsOnly":null}',
      'import:q1:replace_all:pdf-exam-key',
    ]);
    // File khác (đã cắt trang) thì tải lại.
    calls.length = 0;
    const cut = new File(['%PDF-2'], 'de.pdf', { type: 'application/pdf' });
    await runPaperSave(fakeDeps(calls), { ...input, file: cut, uploaded });
    expect(calls).toContain('upload:q1:sp1:2');
  });

  it('cài đặt: mặc định chỉ tài khoản (bỏ khoá), mở cho khách thì ghi rõ false', () => {
    expect(paperSettingsPatch(false)).toEqual({ modes: ['exam'], examAccountsOnly: null });
    expect(paperSettingsPatch(true)).toEqual({ modes: ['exam'], examAccountsOnly: false });
  });
});
