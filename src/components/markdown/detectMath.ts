/*
  Phát hiện rẻ (không parse) xem Markdown có thể chứa công thức hay không, để chỉ tải chunk
  KaTeX khi cần (P2-40). Được phép báo thừa, KHÔNG được báo thiếu: báo thiếu thì công thức hiện
  thành chữ code.
*/

const FENCED_MATH = /^ {0,3}(?:`{3,}|~{3,})[ \t]*math\b/im;

// Khối code rào kín (mở và đóng đủ). Bỏ đi trước khi đếm `$` để code bash (`$HOME`) hay template
// JS (`${a}`) không kéo KaTeX về và làm trang nháy chữ thô. Fence chưa đóng không khớp nên vẫn
// được đếm (chỉ báo thừa).
const CLOSED_BACKTICK_FENCE = /^ {0,3}(`{3,})[^`\n]*\n[\s\S]*?^ {0,3}\1`*[ \t]*\r?$/gm;
const CLOSED_TILDE_FENCE = /^ {0,3}(~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1~*[ \t]*\r?$/gm;

function hasTwoDollars(text: string): boolean {
  const first = text.indexOf('$');
  return first !== -1 && text.indexOf('$', first + 1) !== -1;
}

/**
 * remark-math cần ít nhất hai dấu `$` ngoài khối code, hoặc fence ```math. Có thể báo thừa
 * (vd. "giá $5 và $10", `$` trong code inline) nhưng không bao giờ báo thiếu.
 */
export function mayContainMath(markdown: string): boolean {
  if (FENCED_MATH.test(markdown)) return true;
  if (!hasTwoDollars(markdown)) return false;
  return hasTwoDollars(markdown.replace(CLOSED_BACKTICK_FENCE, '').replace(CLOSED_TILDE_FENCE, ''));
}
