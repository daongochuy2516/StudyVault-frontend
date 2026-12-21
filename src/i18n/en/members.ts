import type { members as vi } from '../vi/members';
import type { EnPart } from './types';

export const members = {
  // Tab Thành viên
  'members.tab': 'Members',
  'members.title': 'Space members',
  'members.intro':
    'Invite accounts to view (when the space is set to "Invited only") or to co-edit the content. The space owner always has full access.',
  'members.listLabel': 'Member list',
  'members.role.owner': 'Owner',
  'members.role.editor': 'Co-editor',
  'members.role.viewer': 'Viewer',
  'members.role.editorHint':
    'Edits content: info, items, questions, lessons, images. Cannot change access, publish or delete.',
  'members.role.viewerHint': 'Views content when the space is set to "Invited only".',
  'members.you': '(you)',
  'members.disabled': 'Locked',
  'members.empty': 'No one invited yet',
  'members.emptyBody': 'Add people by their account email in the field above.',
  'members.manageOnly':
    'Only the space owner or an admin can add members, change roles or remove members.',
  'members.notRestricted':
    'The space is not set to "Invited only", so the "Viewer" role has no effect yet. Co-editors can still edit.',
  'members.add.title': 'Add people',
  'members.add.email': 'Account email',
  'members.add.emailHint':
    'They need an active account. If they do not have one, ask an admin to create an invite code linked to this space.',
  'members.add.role': 'Role',
  'members.add.submit': 'Add',
  'members.add.emailRequired': 'Enter an account email.',
  'members.add.added': 'Added {email}.',
  'members.add.updated': 'Updated the role of {email}.',
  'members.add.notFound': 'No active account uses this email.',
  'members.add.notEditor':
    'This account is not an editor yet. Ask an admin to change its role first, or add it as a "Viewer".',
  'members.add.isOwner': 'This is the space owner, who already has full access.',
  'members.roleLabel': 'Role of {name}',
  'members.roleChanged': 'Changed the role of {name}.',
  'members.remove': 'Remove',
  'members.removeLabel': 'Remove {name} from the space',
  'members.removeTitle': 'Remove {name} from the space?',
  'members.removeMessage': 'They lose access right away. Their learning progress is kept.',
  'members.removed': 'Removed {name}.',

  // Tab Truy cập, trang sửa không gian
  'members.access.coEditorHint':
    'Only the space owner or an admin can change the access level, password, home page listing and publishing.',
  'members.visibility.restrictedHint':
    'Only accounts invited on the Members tab (or that signed up with an invite code linked to this space) can view it.',
  'members.visibility.privateHint':
    'Only admins and people who can edit the space see it. Anyone else who opens the link gets a 404 page.',
  'members.editor.manageOnly': 'Space owner or admin only',
  'members.spaces.coEdit': 'Invited to edit',
  'members.spaces.editorEmptyBody':
    'Create a new space, or ask a space owner to invite you to co-edit on their Members tab.',

  // Menu, điều hướng
  'members.nav.editor': 'Editor',

  // Mã mời gắn không gian
  'members.invite.space': 'Join a space on sign-up',
  'members.invite.spaceNone': 'No space',
  'members.invite.spaceHint':
    'People who sign up with this code are added to the selected space automatically (as "Viewer").',
  'members.invite.spaceLoading': 'Loading spaces…',
  'members.invite.spaceBadge': 'Joins: {title}',
  'members.invite.spaceUnknown': 'Joins a space',

  // Lỗi
  'members.error.ownerImplicit': 'Cannot remove the space owner: the owner has access by default.',
  'members.error.notEditorAccount': 'This account is not an editor, so it cannot co-edit.',

  // /help
  'members.help.title': 'Editors and invited-only spaces',
  'members.help.intro':
    'Besides admins, accounts with the editor role can also create content, but only in their own spaces or spaces they are invited to edit.',
  'members.help.editor':
    'Editors can create new spaces and become their owner: edit content, change the access level, set a password, publish, invite others, delete.',
  'members.help.coEditor':
    'People invited as "Co-editor" can only edit content (info, items, questions, lessons, images, AI import). Access level, password, publishing and deleting stay with the space owner or an admin.',
  'members.help.restricted':
    'An "Invited only" space is open only to accounts on its Members tab. Anyone else who signs in sees a "no access" message.',
  'members.help.invite':
    'Admins can create an invite code linked to a space: anyone who signs up with it joins that space automatically as "Viewer".',
  'members.help.listed':
    'Hiding a space from the home page is not security: anyone with the link can still open its lock page. To limit who can view it, use "Invited only", "Members" or "Password".',
  'members.help.revoke':
    'When you remove someone or lower their role, they lose access the next time a page loads; their learning progress is kept.',
  'members.help.open': 'Open spaces',
} satisfies EnPart<typeof vi>;
