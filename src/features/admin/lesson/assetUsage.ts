// Nơi đang dùng asset (P4-06): đổi tên / xoá asset KHÔNG tự sửa tham chiếu `asset:<tên>` trong bài,
// nên trình quản lý asset cảnh báo các bài đang gọi tên đó.
import type { SpaceLessonBody } from '../../../api/lessons';
import { extractAssetRefs } from '../../../formats/svlf';

export interface AssetUser {
  item_id: string;
  title: string;
}

/** Tên asset → các bài học đang gọi nó (theo thứ tự danh sách bài). */
export function assetUsageMap(lessons: readonly SpaceLessonBody[]): Map<string, AssetUser[]> {
  const map = new Map<string, AssetUser[]>();
  for (const lesson of lessons) {
    for (const name of extractAssetRefs(lesson.body_md)) {
      const list = map.get(name) ?? [];
      list.push({ item_id: lesson.item_id, title: lesson.title });
      map.set(name, list);
    }
  }
  return map;
}

/** Danh sách tên bài rút gọn để hiện trong cảnh báo: "Bài A, Bài B và 3 bài khác". */
export function usersLabel(
  users: readonly AssetUser[],
  max = 3,
): { shown: string[]; more: number } {
  return { shown: users.slice(0, max).map((u) => u.title), more: Math.max(0, users.length - max) };
}
