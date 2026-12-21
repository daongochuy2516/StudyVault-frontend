import { useEffect, useRef, useState } from 'react';
import { headingId } from '../../lib/slug';

/*
  Heading đang đọc, để tô mục lục (P4-08). Dùng IntersectionObserver với một "dải đọc" ở 30% trên
  của khung nhìn (rootMargin cắt 70% dưới):
  - heading nào đang nằm trong dải → heading cuối cùng (theo thứ tự trong bài) trong dải là mục
    đang đọc;
  - không heading nào trong dải → giữ mục cũ, trừ khi mục cũ vừa rời dải XUỐNG phía dưới (người
    đọc cuộn ngược lên trên nó): khi đó mục đang đọc là heading liền trước.
  Không đo lại vị trí mỗi lần cuộn: chỉ chạy khi một heading đi qua mép dải.
*/

export const READING_BAND_MARGIN = '0px 0px -70% 0px';

export interface HeadingCrossing {
  slug: string;
  isIntersecting: boolean;
  /** true = heading nằm dưới dải (đáy dải ở phía trên heading); false = trên dải hoặc trong dải. */
  below: boolean;
}

export interface ActiveState {
  active: string | null;
  inBand: ReadonlySet<string>;
}

/** Tính trạng thái mới sau một loạt thay đổi (một lần gọi callback của IntersectionObserver). */
export function nextActiveState(
  state: ActiveState,
  order: readonly string[],
  crossings: readonly HeadingCrossing[],
): ActiveState {
  const inBand = new Set(state.inBand);
  let active = state.active;
  for (const c of crossings) {
    if (c.isIntersecting) {
      inBand.add(c.slug);
      continue;
    }
    inBand.delete(c.slug);
    if (c.below && active === c.slug) {
      const i = order.indexOf(c.slug);
      active = i > 0 ? (order[i - 1] ?? null) : null;
    }
  }
  if (inBand.size > 0) {
    let best = -1;
    for (const slug of inBand) best = Math.max(best, order.indexOf(slug));
    active = best >= 0 ? (order[best] ?? active) : active;
  }
  return { active, inBand };
}

/**
 * Slug heading đang đọc trong `root` (phần tử chứa bài). `slugs` là thứ tự mục lục. Heading
 * render lại (node mới) được theo dõi lại nhờ MutationObserver.
 */
export function useActiveHeading(
  root: HTMLElement | null,
  slugs: readonly string[],
): string | null {
  const [active, setActive] = useState<string | null>(null);
  const stateRef = useRef<ActiveState>({ active: null, inBand: new Set() });
  const slugKey = slugs.join('\n');

  useEffect(() => {
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const order = slugKey ? slugKey.split('\n') : [];
    if (order.length === 0) return;
    stateRef.current = { active: stateRef.current.active, inBand: new Set() };
    const slugOf = new Map<Element, string>();
    const observer = new IntersectionObserver(
      (entries) => {
        const crossings = entries.flatMap((entry): HeadingCrossing[] => {
          const slug = slugOf.get(entry.target);
          if (!slug) return [];
          const bandBottom = entry.rootBounds
            ? entry.rootBounds.bottom
            : (typeof window === 'undefined' ? 0 : window.innerHeight) * 0.3;
          return [
            {
              slug,
              isIntersecting: entry.isIntersecting,
              below: !entry.isIntersecting && entry.boundingClientRect.top >= bandBottom,
            },
          ];
        });
        if (crossings.length === 0) return;
        stateRef.current = nextActiveState(stateRef.current, order, crossings);
        setActive(stateRef.current.active);
      },
      { rootMargin: READING_BAND_MARGIN, threshold: 0 },
    );

    // Heading có thể chưa có trong DOM (Markdown tải lười, Suspense): theo dõi khi chúng xuất hiện.
    const attach = () => {
      for (const slug of order) {
        const el = root.ownerDocument.getElementById(headingId(slug));
        if (el && root.contains(el) && !slugOf.has(el)) {
          slugOf.set(el, slug);
          observer.observe(el);
        }
      }
      // Node cũ bị thay (render lại) thì bỏ.
      for (const el of [...slugOf.keys()]) {
        if (!root.contains(el)) {
          observer.unobserve(el);
          slugOf.delete(el);
        }
      }
    };
    attach();
    // Gộp các đợt đổi DOM (tô màu code, vẽ Mermaid…) thành một lần quét mỗi khung hình.
    let frame = 0;
    const mutations =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => {
            if (frame) return;
            frame = requestAnimationFrame(() => {
              frame = 0;
              attach();
            });
          });
    mutations?.observe(root, { childList: true, subtree: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      mutations?.disconnect();
      observer.disconnect();
    };
  }, [root, slugKey]);

  return active;
}
