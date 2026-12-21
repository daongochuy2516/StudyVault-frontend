// Hiệu ứng đổi theme (L25, như trietgk1): theme mới lan ra thành hình tròn từ nút vừa bấm.
// Dùng View Transitions API; trình duyệt không hỗ trợ hoặc người dùng bật giảm chuyển động thì
// đổi ngay. CSS đi kèm (::view-transition-*) nằm trong src/index.css, chỉ áp khi html mang
// class THEME_TRANSITION_CLASS để không đụng tới chuyển cảnh khác.

export const THEME_TRANSITION_CLASS = 'sv-theme-transition';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const DURATION_MS = 325;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;
}

/** Có chạy hiệu ứng không (để caller biết `apply` sẽ được gọi trễ, trong lần chụp của trình duyệt). */
export function canAnimateTheme(): boolean {
  return typeof document.startViewTransition === 'function' && !prefersReducedMotion();
}

/**
 * Gọi `apply` (đổi data-theme đồng bộ) bên trong một view transition, mở dần theme mới thành hình
 * tròn tâm ở `origin` (giữa màn hình nếu không có). Không hỗ trợ / giảm chuyển động → gọi ngay.
 */
export function withThemeTransition(apply: () => void, origin?: Element | null): void {
  if (!canAnimateTheme()) {
    apply();
    return;
  }
  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;
  if (origin) {
    const r = origin.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  }
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const root = document.documentElement;
  root.classList.add(THEME_TRANSITION_CLASS);
  const transition = document.startViewTransition(apply);
  transition.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: DURATION_MS,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    .catch(() => {
      // Trình duyệt bỏ qua chuyển cảnh (tab ẩn…): theme vẫn đã đổi trong apply.
    });
  const cleanup = () => root.classList.remove(THEME_TRANSITION_CLASS);
  transition.finished.then(cleanup, cleanup);
}
