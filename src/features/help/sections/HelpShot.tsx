import { useTheme } from '../../../theme/ThemeContext';
import { IMPORT_STEPS } from './importSteps';

/** Ảnh minh hoạ có sẵn trong public/help/<id>-<theme>.webp (chụp bằng app thật, 820×560 CSS px). */
const HELP_SHOTS: ReadonlySet<string> = new Set(
  Array.from({ length: IMPORT_STEPS.length }, (_, i) => `import-step-${i + 1}`),
);

/** Ảnh minh hoạ một bước (P3-21), theo theme đang dùng. Chưa có ảnh cho `id` thì không vẽ gì. */
export function HelpShot({ id, alt }: { id: string; alt: string }) {
  const { theme } = useTheme();
  if (!HELP_SHOTS.has(id)) return null;
  return (
    <img
      src={`/help/${id}-${theme}.webp`}
      alt={alt}
      width={1230}
      height={840}
      loading="lazy"
      decoding="async"
      className="mt-1 h-auto w-full rounded-lg border border-border"
    />
  );
}
