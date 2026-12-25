import type { ReactNode } from 'react';
import { useAssetUrls } from '../../../api/assets';
import type { ExamSignContext } from '../../../api/files';
import { MarkdownAssetsProvider } from '../../../components/markdown/assets';
import type { RevealAsset } from './useReveals';

export function mergeAssets(...lists: (readonly RevealAsset[] | undefined)[]): RevealAsset[] {
  const byName = new Map<string, RevealAsset>();
  for (const list of lists) for (const a of list ?? []) byName.set(a.name, a);
  return [...byName.values()];
}

/** Nguồn URL ảnh `asset:` (lời giải được mở có thể có ảnh). Luôn bọc để khỏi dựng lại cả màn. */
export function ExamAssets({
  assets,
  exam,
  children,
}: {
  assets: readonly RevealAsset[];
  exam: ExamSignContext | null;
  children: ReactNode;
}) {
  const signed = useAssetUrls(assets, { exam });
  return (
    <MarkdownAssetsProvider resolve={signed.resolve} pending={signed.pending}>
      {children}
    </MarkdownAssetsProvider>
  );
}
