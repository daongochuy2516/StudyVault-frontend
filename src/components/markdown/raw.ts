import rehypeRaw from 'rehype-raw';
import { rehypeAllowlistRaw } from './rehype';

/*
  HTML thô trong danh sách cho phép (chế độ đầy đủ). rehype-raw kéo theo parse5 (~55 kB gzip)
  nên tách chunk riêng: Markdown.tsx chỉ tải khi nguồn có dấu hiệu thẻ HTML, quiz / bản gọn không
  bao giờ tải.
*/
export const rawRehypePlugins = [rehypeAllowlistRaw, rehypeRaw] as const;
