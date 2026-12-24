import type { people as vi } from '../vi/people';
import type { EnPart, SameAsVi } from './types';

export const people = {
  // General
  'people.role.member': 'Member',
  'people.role.editor': 'Editor',
  'people.role.admin': 'Admin',
  'people.role.memberHint': 'Can view members-only spaces, take quizzes and save progress.',
  'people.role.editorHint': 'Like a member, plus can edit content when granted access.',
  'people.role.adminHint': 'Full access: spaces, users, invite codes, settings.',
  'people.copyValue': 'Copy {label}',
  'people.copied': 'Copied',
  'people.copyFailed': 'Could not copy. Select the text and copy it manually.',
  'people.done': 'Done',

  // Temporary password
  'people.password.label': 'Temporary password',
  'people.password.hint':
    'At least 8 characters. Send it to the user privately and remind them to change it after signing in.',
  'people.password.generate': 'Generate',
  'people.password.copy': 'Copy password',
  'people.password.short': 'Password must be at least 8 characters.',
  'people.password.long': 'Password can be at most 72 characters.',

  // Users page
  'people.users.title': 'Users',
  'people.users.subtitle': 'Create accounts, change roles, lock or delete.',
  'people.users.add': 'Add user',
  'people.users.search': 'Search by name or email',
  'people.users.count': '{shown} / {total|# user|# users}',
  'people.users.empty': 'No users yet',
  'people.users.emptyBody': 'Create accounts here or send invite codes so people can sign up.',
  'people.users.noMatch': 'No one matches “{q}”',
  'people.users.noMatchBody': 'Try another keyword or clear the search.',
  'people.users.clearSearch': 'Clear search',
  'people.users.you': 'You',
  'people.users.locked': 'Locked',
  'people.users.unconfirmed': 'Email not confirmed',
  'people.users.confirmEmail': 'Confirm email',
  'people.users.noEmail': 'No email',
  'people.users.never': 'Never signed in',
  'people.users.viaAdmin': 'Created by admin',
  'people.users.col.name': 'User',
  'people.users.col.role': 'Role',
  'people.users.col.invite': 'Invite code used',
  'people.users.col.lastSeen': 'Last seen',
  'people.users.col.actions': 'Actions',
  'people.users.actionsFor': 'Actions for {name}',
  'people.users.changeRole': 'Change role',
  'people.users.lock': 'Lock account',
  'people.users.unlock': 'Unlock',
  'people.users.resetPassword': 'Reset password',
  'people.users.delete': 'Delete account',

  // Create user
  'people.create.title': 'Add user',
  'people.create.description':
    'The account works right away, with no invite code or email confirmation.',
  'people.create.email': 'Email',
  'people.create.name': 'Display name',
  'people.create.role': 'Role',
  'people.create.submit': 'Create account',
  'people.create.success': 'Account created for {name}',
  'people.create.doneTitle': 'Account created',
  'people.create.doneBody':
    'Send these sign-in details to {name}. The password is shown only once; after closing you cannot see it again.',
  'people.create.copyAll': 'Copy email and password',
  'people.create.credentials': 'Email: {email}\nPassword: {password}',
  'people.form.emailInvalid': 'Invalid email format.',
  'people.form.nameRequired': 'Enter a display name (max 80 characters).',

  // Change role
  'people.role.title': 'Change role',
  'people.role.description': 'Role of {name}. Changes take effect immediately.',
  'people.role.save': 'Save role',
  'people.role.demote': 'Demote',
  'people.role.demoteWarning':
    '{name} will lose admin rights immediately and can no longer open the admin pages.',
  'people.role.selfWarning':
    'This is your account. After saving you will lose admin rights and be taken out of this page.',
  'people.role.success': 'Changed the role of {name} to {role}',

  // Lock / unlock
  'people.lock.title': 'Lock the account of {name}?',
  'people.lock.message':
    '{name} loses all access immediately, even with a page open: they cannot sign in, view members-only spaces or take quizzes. Their data is kept, and you can unlock the account at any time.',
  'people.lock.selfMessage':
    'This is your account. Once locked, you lose access immediately and only another admin can unlock it.',
  'people.lock.confirm': 'Lock',
  'people.lock.success': 'Locked {name}',
  'people.unlock.title': 'Unlock {name}?',
  'people.unlock.message':
    '{name} can sign in and use the site again right away, with the same role.',
  'people.unlock.confirm': 'Unlock',
  'people.unlock.success': 'Unlocked {name}',

  // Reset password
  'people.confirmEmail.title': 'Confirm the email of {name}?',
  'people.confirmEmail.message':
    'The account can sign in right away with its current password, without the link in the email. Only confirm if you are sure {email} belongs to this person.',
  'people.confirmEmail.confirm': 'Confirm email',
  'people.confirmEmail.success': 'Email confirmed for {name}',
  'people.reset.title': 'Reset password',
  'people.reset.description':
    'Set a new password for {name}. The old password stops working immediately.',
  'people.reset.submit': 'Set password',
  'people.reset.success': 'Password reset for {name}',
  'people.reset.doneBody':
    'Send the new password to {name}. It is shown only once; after closing you cannot see it again.',

  // Delete
  'people.delete.title': 'Delete the account of {name}?',
  'people.delete.message':
    'The account is deleted permanently, along with all quiz history, learning progress and granted access. This cannot be undone.',
  'people.delete.selfMessage':
    'This is your account. Once deleted, you are signed out and can never sign in again.',
  'people.delete.confirm': 'Delete permanently',
  'people.delete.success': 'Deleted the account of {name}',

  // Invite codes
  'people.invites.title': 'Invite codes',
  'people.invites.subtitle': 'Only people with an invite code can sign up on their own.',
  'people.invites.create': 'Create invite code',
  'people.invites.filter': 'Filter invite codes',
  'people.invites.filterActive': 'Usable',
  'people.invites.filterAll': 'All',
  'people.invites.empty': 'No invite codes yet',
  'people.invites.emptyBody': 'Create a code, then send the link to the people you want to invite.',
  'people.invites.emptyActive': 'No usable codes left',
  'people.invites.emptyActiveBody':
    'Older codes have expired, run out of uses or been revoked. See them in the All tab.',
  'people.invites.signupOff':
    'Sign-up is turned off, so all invite codes are paused. Turn it back on in Settings.',
  'people.invites.openSettings': 'Open Settings',
  'people.invites.status.active': 'Usable',
  'people.invites.status.expired': 'Expired',
  'people.invites.status.used_up': 'Used up',
  'people.invites.status.revoked': 'Revoked',
  'people.invites.uses': 'Used {used}/{max}',
  'people.invites.expires': 'Expires {date}',
  'people.invites.noExpiry': 'No expiry',
  'people.invites.noNote': 'No note',
  'people.invites.usedBy': 'Used by',
  'people.invites.copyLink': 'Copy invite link',
  'people.invites.copyCode': 'Copy code',
  'people.invites.revoke': 'Revoke',
  'people.invites.revokeTitle': 'Revoke code {code}?',
  'people.invites.revokeMessage':
    'This link and code can no longer be used to sign up. Accounts already created with the code are not affected.',
  'people.invites.revokeSuccess': 'Code revoked',
  'people.invites.unknownUser': 'Deleted account',

  // Create invite code
  'people.inviteForm.title': 'Create invite code',
  'people.inviteForm.note': 'Note',
  'people.inviteForm.noteHint': 'Optional. For example: “Class K66, group 2”.',
  'people.inviteForm.maxUses': 'Number of uses',
  'people.inviteForm.maxUsesHint': 'Each sign-up uses one (1–1000).',
  'people.inviteForm.maxUsesInvalid': 'Enter a number from 1 to 1000.',
  'people.inviteForm.expiry': 'Expires after',
  'people.inviteForm.expiry.1': '1 day',
  'people.inviteForm.expiry.7': '7 days',
  'people.inviteForm.expiry.14': '14 days',
  'people.inviteForm.expiry.30': '30 days',
  'people.inviteForm.expiry.none': 'Never',
  'people.inviteForm.role': 'Role on sign-up',
  'people.inviteForm.submit': 'Create code',
  'people.inviteForm.success': 'Invite code created',
  'people.inviteForm.doneTitle': 'Invite code ready',
  'people.inviteForm.doneBody':
    'Send this link to the person you are inviting. The code is already filled in.',
  'people.inviteForm.code': 'Code',
  'people.inviteForm.link': 'Invite link',
  'people.inviteForm.another': 'Create another code',

  // Settings
  'people.settings.title': 'Settings',
  'people.settings.subtitle': 'General site info and sign-up.',
  'people.settings.general': 'Site info',
  'people.settings.siteName': 'Site name',
  'people.settings.siteNameInvalid': 'Enter a site name (1–60 characters).',
  'people.settings.tagline': 'Tagline',
  'people.settings.taglineHint': 'Shown under the site name on the home page. Max 200 characters.',
  'people.settings.taglineInvalid': 'Tagline can be at most 200 characters.',
  'people.settings.access': 'Access',
  'people.settings.ttl': 'Default unlock duration',
  'people.settings.ttlHint':
    'How long guests who unlock a password-protected space keep access (when the space does not set its own).',
  'people.settings.ttl.d1': '1 day',
  'people.settings.ttl.d7': '7 days',
  'people.settings.ttl.d30': '30 days',
  'people.settings.ttl.d90': '90 days',
  'people.settings.ttl.d365': '1 year',
  'people.settings.ttlCustom': 'Current: {value}',
  'people.settings.signup': 'Allow sign-up with invite codes',
  'people.settings.signupHint':
    'When off, all invite codes are paused (emergency switch against spam)',
  'people.settings.save': 'Save changes',
  'people.settings.discard': 'Discard',
  'people.settings.saved': 'Settings saved',
  'people.settings.unsaved': 'Unsaved changes',
  'people.settings.missing':
    'The settings row is missing from the database. Run migration 002 again.',

  // User details (/admin/users/:userId)
  'people.user.title': 'User details',
  'people.user.back': 'Back to users',
  'people.user.notFound': 'User not found',
  'people.user.notFoundBody': 'The account may have been deleted.',
  'people.user.tab.info': 'Info',
  'people.user.tab.progress': 'Progress',
  'people.user.tabs': 'User sections',
  'people.user.progressEmpty': 'This user has not taken any quiz or read any lesson yet',
  'people.user.field.email': 'Email',
  'people.user.field.role': 'Role',
  'people.user.field.status': 'Status',
  'people.user.field.lastSeen': 'Last seen',
  'people.user.field.created': 'Created',
  'people.user.field.invite': 'Invite code',
  'people.user.active': 'Active',
  'people.user.open': 'View details for {name}',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = [
  'people.role.admin',
  'people.copyValue',
  'people.create.email',
  'people.user.field.email',
];
