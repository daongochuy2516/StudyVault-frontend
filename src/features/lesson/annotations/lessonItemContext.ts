import { createContext, useContext } from 'react';

/*
  Chỗ mở rộng của trình đọc bài học (W9 đặt, W10 dùng): LessonReader bọc thân bài trong provider
  này để thành phần nhúng trong Markdown (vd. câu hỏi :::quiz) biết mục đang đọc mà không phải sửa
  bên trong trình đọc hay truyền prop qua Markdown. Ngoài trình đọc (xem trước của wizard, trình
  soạn) giá trị là null.
*/

export interface LessonItemInfo {
  /** Id mục bài học đang đọc. */
  itemId: string;
}

export const LessonItemContext = createContext<LessonItemInfo | null>(null);

/** Mục bài học đang đọc, hoặc null khi không ở trong trình đọc. */
export function useLessonItem(): LessonItemInfo | null {
  return useContext(LessonItemContext);
}
