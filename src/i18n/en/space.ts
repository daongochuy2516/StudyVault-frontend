import type { space as vi } from '../vi/space';
import type { EnPart, SameAsVi } from './types';

export const space = {
  'home.spacesHeading': 'Study spaces',
  'home.create': 'Create space',
  'home.recentHeading': 'Continue learning',
  'home.emptyAdmin': 'Create your first space to get started.',
  'home.recentIn': 'in {space}',
  'home.itemCount': '{n|# item|# items}',

  'space.access.public': 'Public',
  'space.access.password': 'Password',
  'space.access.members': 'Members',
  'space.access.restricted': 'Invited only',
  'space.access.private': 'Private',
  'space.draft': 'Draft',
  'space.edit': 'Edit',
  'space.editSpace': 'Edit space',
  'space.itemsEmpty': 'No items yet',
  'space.itemsEmptyBody': 'This space has no content yet. Check back later.',
  'space.itemsEmptyAdmin': 'Add quizzes, lessons or links on the edit page.',
  'space.ungrouped': 'Other',
  'space.contents': 'Contents',
  'space.itemDetails': 'View notes',
  'space.backToHome': 'Back to home',

  'item.type.quiz': 'Quiz',
  'item.type.lesson': 'Lesson',
  'item.type.pdf': 'PDF',
  'item.type.html': 'HTML page',
  'item.type.link': 'Link',
  'item.breadcrumb': 'Breadcrumb',
  'item.openLink': 'Open link',
  'item.opensAt': 'Opens {host} in a new tab.',
  'item.badLink': 'This link is not valid.',
  'item.comingSoon': 'Coming soon',
  'item.comingSoonBody':
    'A viewer for this content type is in progress and will arrive in a later version.',

  'lock.passwordTitle': 'This space needs a password',
  'lock.passwordLabel': 'Password',
  'lock.passwordRequired': 'Enter the password to unlock.',
  'lock.submit': 'Unlock',
  'lock.wrong': 'Wrong password.',
  'lock.wrongRemaining': 'Wrong password. {n|# attempt|# attempts} left.',
  'lock.wrongLast': 'Wrong password. You are out of attempts; wait 15 minutes and try again.',
  'lock.rateLimited': 'Try again in 15 minutes',
  'lock.rateLimitedBody': 'Too many wrong attempts. You can try again at {time} ({relative}).',
  'lock.rateLimitedNoTime': 'Too many wrong attempts. Wait a while and try again.',
  'lock.unlocked': 'Unlocked.',
  'lock.captchaPending': 'Checking that you are not a robot. Wait a moment, then try again.',
  'lock.haveAccount': 'Have an account?',
  'lock.login': 'Sign in',
  'lock.membersTitle': 'This content is for members',
  'lock.membersBody': 'Sign in with your account to view it.',
  'lock.notInvitedTitle': 'You have not been invited to this space',
  'lock.notInvitedBody': 'Ask the space manager to add you to the list if you need access.',
  'lock.disabledTitle': 'Your account has been locked',
  'lock.disabledBody':
    'Locked accounts cannot use member access. Contact an admin if you think this is a mistake.',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = ['item.type.quiz'];
