import type { audit as vi } from '../vi/audit';
import type { EnPart, SameAsVi } from './types';

// Không đặt dấu ngoặc nhọn kép trong chuỗi: t() thay {tên} bằng tham số.
export const audit = {
  // Điều hướng, trang
  'audit.nav': 'Audit log',
  'audit.tab': 'Audit log',
  'audit.title': 'Audit log',
  'audit.intro':
    'Every change to content, permissions and settings is recorded automatically: who did it, when, and what changed. No one can edit or delete the log.',
  'audit.tabIntro':
    'Changes in this space: items, questions, lessons, files, members, password. Editors of the space can see this too.',

  // Bộ lọc
  'audit.filter.label': 'Filter the log',
  'audit.filter.entity': 'Data type',
  'audit.filter.action': 'Action',
  'audit.filter.space': 'Space',
  'audit.filter.from': 'From',
  'audit.filter.to': 'To',
  'audit.filter.all': 'All',
  'audit.filter.clear': 'Clear filters',
  'audit.filter.actor': 'By: {name}',
  'audit.filter.removeActor': 'Remove person filter',
  'audit.filter.byActor': 'Show only actions by {name}',
  'audit.filter.bySpace': 'Show only space {space}',
  'audit.filter.badRange': 'The start date is after the end date.',

  // Hành động
  'audit.action.insert': 'Add',
  'audit.action.update': 'Edit',
  'audit.action.delete': 'Delete',
  'audit.action.trash': 'Move to trash',
  'audit.action.restore': 'Restore',
  'audit.action.publish': 'Publish',
  'audit.action.unpublish': 'Unpublish',
  'audit.action.password_change': 'Change password',
  'audit.action.bulk_insert': 'Bulk add',
  'audit.action.bulk_update': 'Bulk edit',
  'audit.action.bulk_delete': 'Bulk delete',
  'audit.action.undo': 'Undo import',

  // Loại dữ liệu
  'audit.entity.spaces': 'Spaces',
  'audit.entity.items': 'Items',
  'audit.entity.quizzes': 'Quiz settings',
  'audit.entity.quiz_sections': 'Quiz sections',
  'audit.entity.questions': 'Questions',
  'audit.entity.lessons': 'Lessons',
  'audit.entity.links': 'Links',
  'audit.entity.item_files': 'Item files',
  'audit.entity.assets': 'Images',
  'audit.entity.space_members': 'Space members',
  'audit.entity.space_secrets': 'Space passwords',
  'audit.entity.import_runs': 'Imports',
  'audit.entity.invite_codes': 'Invite codes',
  'audit.entity.profiles': 'Accounts',
  'audit.entity.site_settings': 'Site settings',
  'audit.entity.prompt_overrides': 'Prompt templates',

  // Người làm
  'audit.actor.system': 'System',
  'audit.actor.unknown': 'Unnamed account',
  'audit.role.system': 'system',
  'audit.role.visitor': 'guest',
  'audit.role.anonymous': 'anonymous session',
  'audit.role.member': 'member',
  'audit.role.editor': 'editor',
  'audit.role.admin': 'admin',

  // Danh sách
  'audit.list': 'Log entries',
  'audit.empty': 'No log entries yet',
  'audit.emptyBody':
    'Changes to content, permissions and settings appear here as soon as someone makes them.',
  'audit.emptyFiltered': 'No entries match the filters',
  'audit.emptyFilteredBody': 'Try removing some filters or widening the date range.',
  'audit.loadMore': 'Load more',
  'audit.end': 'End of the log.',
  'audit.spaceDeleted': 'Deleted space',
  'audit.spaceTrashed': '{title} (in trash)',
  'audit.inSpace': 'In {space}',
  'audit.withRole': '{name} ({role})',

  // Chi tiết thay đổi
  'audit.diff.show': 'Show details',
  'audit.diff.hide': 'Hide details',
  'audit.diff.region': 'Change details',
  'audit.diff.field': 'Field',
  'audit.diff.before': 'Before',
  'audit.diff.after': 'After',
  'audit.diff.value': 'Value',
  'audit.diff.empty': 'No details.',
  'audit.diff.text': '{len|# character|# characters}',
  'audit.diff.textHint':
    'Long content is stored only as its length and a hash, not the full text. A different hash means the content changed.',
  'audit.diff.truncated':
    'The change was too large ({size}), so the log only stores the names of the changed fields: {keys}.',
  'audit.diff.bulk': '{count|# row|# rows} in one write',
  'audit.diff.sampleNumbers': 'Question numbers: {list}',
  'audit.diff.sampleKeys': 'Sections: {list}',
  'audit.diff.more': '{list} …',
  'audit.diff.fields': 'Changed fields: {list}',
  'audit.diff.password':
    'The space password was set or changed. The log never stores the password or its hash.',
  'audit.diff.passwordAccount':
    'An admin reset the password of this account. The log never stores the password or its hash.',
  'audit.diff.passwordCleared': 'The space password was removed.',
  'audit.diff.undo': 'Undid an import (mode: {mode}, imported {time}).',
  'audit.diff.undoStats':
    'Questions in that import: {inserted} added, {updated} updated, {deleted} deleted.',
  'audit.diff.null': '(empty)',
  'audit.diff.yes': 'Yes',
  'audit.diff.no': 'No',

  // Trợ giúp
  'audit.help.title': 'Audit log',
  'audit.help.intro':
    'StudyVault records every important change right in the database, including changes made outside the website. Things the system runs on its own (scheduled cleanup, maintenance) show “System” as the actor.',
  'audit.help.what':
    'Recorded: creating / editing / deleting spaces and items, moving to trash, restoring, publishing, quiz questions and sections (one entry per write, so importing 1000 questions is one entry), lessons, files, images, members, space password changes, undoing imports, invite codes, account role / lock / name, admins creating an account, inviting by email, resetting a password or confirming an email, site settings, prompt templates.',
  'audit.help.notLogged':
    'Not recorded: attempts, learning progress, review, bookmarks, personal notes and last visit. Reordering or edits that only change timestamps are not recorded either.',
  'audit.help.privacy':
    'The log does not copy long content (lesson bodies, question stems, explanations, notes, prompt templates) word for word; it stores only the length and a hash. Passwords and password hashes never go into the log.',
  'audit.help.retention':
    'The log is kept for about 180 days; older entries may be cleaned up. No one can edit or delete entries by hand.',
  'audit.help.who':
    'Admins see everything under Admin → Audit log. Editors see the log of spaces they can edit in that space’s Audit log tab.',
  'audit.help.open': 'Open audit log',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = ['audit.role.admin'];
