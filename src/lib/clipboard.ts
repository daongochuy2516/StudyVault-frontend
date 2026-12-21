/**
 * Copy vào clipboard. navigator.clipboard cần HTTPS / localhost và quyền; khi không có
 * (trình duyệt cũ, http qua IP LAN) thì lùi về textarea + execCommand.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // rơi xuống cách dự phòng
  }
  // Ô tạm phải nhận focus để chọn chữ; xong thì trả focus về chỗ cũ (vd. nút trong hộp thoại, khỏi
  // thoát khỏi vùng giữ focus của hộp thoại).
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  } finally {
    previous?.focus({ preventScroll: true });
  }
}
