import type { auth as vi } from '../vi/auth';
import type { EnPart } from './types';

export const auth = {
  // Sign in
  'auth.login.title': 'Sign in',
  'auth.login.subtitle': 'Keep your progress and notes with your account',
  'auth.login.submit': 'Sign in',
  'auth.login.success': 'Signed in',
  'auth.login.disabled': 'This account has been locked',
  'auth.login.unconfirmed.title': 'Email not confirmed yet',
  'auth.login.unconfirmed.body':
    'Open the confirmation email sent to {email} and click its link, then sign in again. If you cannot find it, check Spam.',
  'auth.login.unconfirmed.askAdmin': 'Contact an admin to get your email confirmed.',
  'auth.login.unconfirmed.resend': 'Resend confirmation email',
  'auth.login.unconfirmed.sent': 'Confirmation email sent again. Use the link in the newest one.',
  'auth.login.noAccount': 'Have an invite code?',
  'auth.login.toSignup': 'Sign up',
  'auth.login.forgot': 'Forgot password?',
  'auth.login.forgotHelp': 'Contact an admin to reset your password.',

  // Shared fields
  'auth.field.email': 'Email',
  'auth.field.password': 'Password',
  'auth.field.displayName': 'Display name',
  'auth.field.inviteCode': 'Invite code',
  'auth.field.required': 'This field is required.',
  'auth.field.emailInvalid': 'Enter a valid email address.',
  'auth.field.passwordMin': 'Password must be at least 8 characters.',
  'auth.field.displayNameMax': 'Name can be at most 80 characters.',
  'auth.captcha.required': 'Wait for the spam check to finish, then try again.',
  'auth.captcha.failed':
    'The spam check failed. Turn off ad / tracking blockers for this site or try again.',
  'auth.captcha.retry': 'Try again',

  // Sign up
  'auth.signup.title': 'Sign up',
  'auth.signup.subtitle': 'You need an invite code from an admin to create an account.',
  'auth.signup.submit': 'Create account',
  'auth.signup.success': 'Account created.',
  'auth.signup.passwordHint': 'At least 8 characters.',
  'auth.signup.inviteHint': '12 characters, included in your invite link.',
  'auth.signup.privacy': 'Admins can see your quiz history.',
  'auth.signup.haveAccount': 'Already have an account?',
  'auth.signup.toLogin': 'Sign in',
  'auth.invite.checking': 'Checking code…',
  'auth.invite.ok': 'Invite code is valid.',
  'auth.invite.not_found': 'This invite code does not exist.',
  'auth.invite.expired': 'This invite code has expired.',
  'auth.invite.used_up': 'This invite code has no uses left.',
  'auth.invite.revoked': 'This invite code has been revoked.',
  'auth.invite.signup_disabled': 'Sign-up is temporarily closed.',
  'auth.invite.length': 'Invite codes have 12 characters.',

  // Account
  'account.title': 'Account',
  'account.profile.title': 'Profile',
  'account.profile.emailHint': 'Email cannot be changed. Contact an admin if you need to.',
  'account.profile.save': 'Save name',
  'account.profile.saved': 'Display name saved',
  'account.password.title': 'Change password',
  'account.password.new': 'New password',
  'account.password.confirm': 'Confirm new password',
  'account.password.mismatch': 'The passwords do not match.',
  'account.password.submit': 'Change password',
  'account.password.saved': 'Password changed',
  'account.theme.title': 'Appearance',
  'account.theme.label': 'Color mode',
  'account.privacy.title': 'Privacy',
  'account.privacy.body':
    'Admins can see your quiz history (scores, times, answers) to track learning progress.',
  'account.signOut': 'Sign out',
  'account.signedOut': 'Signed out',

  // App shell
  'nav.main': 'Main navigation',
  'nav.admin': 'Admin',
  'nav.account': 'Account',
  'menu.open': 'Open account menu',
  'menu.label': 'Account menu',
  'menu.account': 'Account',
  'menu.admin': 'Admin',
  'menu.signOut': 'Sign out',
} satisfies EnPart<typeof vi>;
