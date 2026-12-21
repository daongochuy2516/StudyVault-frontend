/*
  Chunk phụ của Markdown (KaTeX, rehype-raw, svlf) đọc bằng `use(promise)`.

  Luôn gọi `use()` với CÙNG một promise mỗi khi cần chunk, kể cả khi đã tải xong: nếu render bị
  suspend ở `use()` rồi lần chạy lại bỏ qua `use()` (vd. `mod ?? use(p)` khi `mod` đã có), React
  báo "called use() to suspend in a previous render but did not call use() when it finished".
  Promise được đánh dấu `status = 'fulfilled'` ngay khi xong (giao thức thenable React đọc), nên
  `use()` trên chunk đã tải (cả khi tải trước ngoài React) trả về đồng bộ, không suspend.
  Tải hỏng → null, không thử lại trong phiên (khỏi lặp suspend vô hạn).
*/

type Tracked<T> = Promise<T> & { status?: 'pending' | 'fulfilled' | 'rejected'; value?: T };

export function lazyChunk<T>(load: () => Promise<T>): () => Promise<T | null> {
  let promise: Tracked<T | null> | undefined;
  return () => {
    if (!promise) {
      const p: Tracked<T | null> = load().then(
        (mod) => mod,
        () => null,
      );
      void p.then((value) => {
        p.status = 'fulfilled';
        p.value = value;
      });
      promise = p;
    }
    return promise;
  };
}
