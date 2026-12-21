import type { trash as vi } from '../vi/trash';
import type { EnPart } from './types';

export const trash = {
  // Điều hướng, trang
  'trash.nav': 'Trash',
  'trash.title': 'Trash',
  'trash.intro':
    'Deleted items and spaces stay here for 30 days. During that time you can restore them intact (questions, learning progress, files); after that they are deleted permanently.',
  'trash.view.label': 'Trash type',
  'trash.view.items': 'Items ({count})',
  'trash.view.spaces': 'Spaces ({count})',
  'trash.listItems': 'Items in trash',
  'trash.listSpaces': 'Spaces in trash',
  'trash.empty.items': 'No items in the trash',
  'trash.empty.itemsBody': 'Items deleted on a space’s Items tab stay here for 30 days.',
  'trash.empty.spaces': 'No spaces in the trash',
  'trash.empty.spacesBody':
    'Spaces moved to the trash on the Danger zone tab stay here for 30 days. Only space owners and admins see them.',
  'trash.inSpace': 'In {space}',
  'trash.deletedBy': 'Deleted by {name} {time}',
  'trash.unknownActor': 'Deleted account',
  'trash.purgeAt': 'Auto-deletes permanently on {date}',
  'trash.purgeOverdue': 'Overdue, waiting for cleanup job',
  'trash.itemCount': '{count|# item|# items}',
  'trash.questionCount': '{count|# question|# questions}',

  // Khôi phục
  'trash.restore': 'Restore',
  'trash.restoreLabel': 'Restore “{title}”',
  'trash.restoreTitle': 'Restore “{title}”?',
  'trash.restoreItemBody':
    'The item returns to its space as it was when deleted (draft or published), with its questions, learning progress and files.',
  'trash.restoreSpaceBody':
    'The space returns with all its items, access level and status as they were when deleted. Items deleted individually stay in the trash.',
  'trash.restoreSlug': 'Slug after restore',
  'trash.restoreSlugHint':
    'Leave as is unless you need to change it. Lowercase letters without accents, digits and hyphens only.',
  'trash.restoreSubmit': 'Restore',
  'trash.restored': 'Restored “{title}”.',
  'trash.restoredOpen': 'Open',

  // Xoá vĩnh viễn
  'trash.purge': 'Delete permanently',
  'trash.purgeLabel': 'Delete “{title}” permanently',
  'trash.purgeTitle': 'Delete “{title}” permanently?',
  'trash.purgeItemMessage':
    'Deletes the item along with its questions, attempts, learning progress, notes and files. This cannot be undone. Type the slug {slug} to confirm.',
  'trash.purgeSpaceMessage':
    'Deletes the space along with all its items, questions, learning progress, notes and files. This cannot be undone. Type the slug {slug} to confirm.',
  'trash.purged': 'Deleted “{title}” permanently.',

  // Dọn file trên R2 (admin)
  'trash.gc.cleaned': 'Removed {count|# file|# files} of permanently deleted content from storage.',
  'trash.gc.failed':
    'Could not remove {count|# file|# files} from storage yet. Will retry the next time you open this page.',

  // Tab Mục của không gian: xoá = chuyển vào thùng rác, có hoàn tác
  'trash.item.move': 'Move to trash',
  'trash.item.moveLabel': 'Move “{title}” to trash',
  'trash.undo.moved': 'Moved “{title}” to trash.',
  'trash.undo.action': 'Undo',
  'trash.undo.dismiss': 'Close',
  'trash.undo.restored': 'Undone: “{title}” is back in the space.',
  'trash.undo.region': 'Undo delete',

  // Tab Xoá của không gian
  'trash.space.title': 'Move space to trash',
  'trash.space.body':
    'The space and all its items are hidden from learners right away. For 30 days, the space owner or an admin can restore it on the Trash page; after that it is deleted permanently along with its files.',
  'trash.space.action': 'Move to trash',
  'trash.space.confirmTitle': 'Move “{title}” to trash?',
  'trash.space.confirmMessage':
    'Learners lose access right away. The slug {slug} stays reserved for this space until it is deleted permanently.',
  'trash.space.done': 'Moved “{title}” to trash. Restore it within 30 days on the Trash page.',
  'trash.space.openTrash': 'Open trash',

  // Lỗi (015_trash)
  'trash.error.inTrash': 'This content is in the trash. Restore it before editing.',
  'trash.error.spaceInTrash': 'This space is in the trash. Restore the space first.',
  'trash.error.slugInTrash':
    'This slug is held by a deleted item or space in the trash. Restore it and change its slug, or pick another slug.',
  'trash.error.notInTrash': 'This content is no longer in the trash.',

  // Trợ giúp
  'trash.help.title': 'Trash and restore',
  'trash.help.intro':
    'Deleting an item or space does not remove it right away: the content goes to the trash for 30 days, hidden from learners but fully intact.',
  'trash.help.items':
    'Delete an item on a space’s Items tab: the item goes to the trash and an "Undo" bar appears for a few seconds so you can get it back right away.',
  'trash.help.spaces':
    'Move a whole space to the trash on its Danger zone tab (space owner or admin only). Its items go with it.',
  'trash.help.restore':
    'On the Trash page, Restore brings content back as it was when deleted; you can change the slug while restoring. An item can only be restored while its space is not deleted.',
  'trash.help.locked':
    'Content in the trash cannot be edited (you get an "is in the trash" error). Its slug stays reserved, so new items or spaces cannot reuse it.',
  'trash.help.purge':
    'Delete permanently (you must retype the slug) removes questions, learning progress, notes and files for good. This cannot be undone.',
  'trash.help.who':
    'Editors see deleted items from spaces they can edit, and deleted spaces they own; admins see everything.',
  'trash.help.open': 'Open trash',
} satisfies EnPart<typeof vi>;
