// Phím tắt "/" mở tìm kiếm (như GitHub, YouTube). Không bắt khi đang gõ, đang mở hộp thoại, có phím
// bổ trợ, hoặc đang làm bài (?view=play: rời trang giữa giờ thi là tai nạn).

/** Id ô tìm của trang /search (phím / ở chính trang này đưa focus vào ô). */
export const SEARCH_INPUT_ID = 'site-search-input';

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag !== 'INPUT') return false;
  const type = (target as HTMLInputElement).type;
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(
    type,
  );
}

function dialogOpen(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

export function isSearchShortcut(e: KeyboardEvent, search: string): boolean {
  if (e.key !== '/' || e.defaultPrevented || e.isComposing) return false;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (isTypingTarget(e.target)) return false;
  if (dialogOpen()) return false;
  if (new URLSearchParams(search).get('view') === 'play') return false;
  return true;
}
