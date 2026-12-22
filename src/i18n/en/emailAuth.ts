import type { emailAuth as vi } from '../vi/emailAuth';
import type { EnPart } from './types';

export const emailAuth = {
  // /forgot-password
  'emailAuth.forgot.title': 'Forgot password',
  'emailAuth.forgot.subtitle':
    'Enter your account email and StudyVault will send you a link to set a new password.',
  'emailAuth.forgot.submit': 'Send link',
  'emailAuth.forgot.sentTitle': 'Check your inbox',
  'emailAuth.forgot.sentBody':
    'If {email} has an account, a password reset link has been sent there. The link works once, for 1 hour.',
  'emailAuth.forgot.spamHint':
    'No email? Check your Spam or Promotions folder, wait a minute, then send it again.',
  'emailAuth.forgot.again': 'Send again',
  'emailAuth.forgot.offBody':
    'This site cannot send email yet. Contact an admin to reset your password.',
  'emailAuth.backToLogin': 'Back to sign in',

  // Ô mật khẩu mới (dùng chung cho /welcome và /reset-password)
  'emailAuth.password.new': 'New password',
  'emailAuth.password.confirm': 'Confirm password',
  'emailAuth.password.hint': '8 to 72 characters.',
  'emailAuth.password.short': 'Password must be at least 8 characters.',
  'emailAuth.password.long': 'Password can be at most 72 characters.',
  'emailAuth.password.mismatch': 'The passwords do not match.',
  'emailAuth.password.account': 'Account: {email}',

  // /reset-password
  'emailAuth.reset.title': 'Set a new password',
  'emailAuth.reset.subtitle': 'Choose a new password for your account.',
  'emailAuth.reset.submit': 'Save password',
  'emailAuth.reset.success': 'Password changed. You are signed in.',
  'emailAuth.reset.signedInTitle': 'You are signed in',
  'emailAuth.reset.signedInBody': 'To change your password, go to the Account page.',
  'emailAuth.reset.toAccount': 'Open Account',

  // /welcome
  'emailAuth.welcome.title': 'Activate your account',
  'emailAuth.welcome.subtitle':
    'Set a password so you can sign in with your email and password next time. This step is required.',
  'emailAuth.welcome.hello': 'Account: {name}',
  'emailAuth.welcome.submit': 'Set password and start',
  'emailAuth.welcome.success': 'Password set.',
  'emailAuth.welcome.readyTitle': 'Your account is ready',
  'emailAuth.welcome.readyBody':
    'You are signed in. You can change your password any time on the Account page.',
  'emailAuth.welcome.toHome': 'Go to home',

  // Link hỏng / hết hạn
  'emailAuth.link.invalidTitle': 'This link cannot be used',
  'emailAuth.link.expired':
    'The link has expired or has already been used. Each link works once, for 1 hour.',
  'emailAuth.link.invalid': 'No valid link found. Open the latest link in your email.',
  'emailAuth.link.requestNew': 'Send a new link',
  'emailAuth.link.askAdmin': 'Ask an admin to send you a new invitation link.',
  'emailAuth.link.askAdminReset': 'Contact an admin to reset your password.',

  // /auth/confirm: màn xác nhận trước khi dùng link trong thư (10 §4b, D-58)
  'emailAuth.confirm.recovery.title': 'Set a password with this link',
  'emailAuth.confirm.recovery.body':
    'This link signs in to the account that received the email so you can set a new password (a password reset, or an invitation from an admin).',
  'emailAuth.confirm.recovery.submit': 'Continue to set password',
  'emailAuth.confirm.invite.title': 'Accept invitation',
  'emailAuth.confirm.invite.body':
    'This link signs in to the invited account so you can set a password.',
  'emailAuth.confirm.invite.submit': 'Accept invitation',
  'emailAuth.confirm.magiclink.title': 'Sign in with a link',
  'emailAuth.confirm.magiclink.body': 'This link signs in to the account that received the email.',
  'emailAuth.confirm.magiclink.submit': 'Sign in',
  'emailAuth.confirm.signup.title': 'Confirm your email',
  'emailAuth.confirm.signup.body':
    'This link confirms the email, activates the account and signs in to it.',
  'emailAuth.confirm.signup.submit': 'Confirm email',
  'emailAuth.confirm.emailChange.title': 'Confirm email change',
  'emailAuth.confirm.emailChange.body': "This link confirms the account's new email address.",
  'emailAuth.confirm.emailChange.submit': 'Confirm',
  'emailAuth.confirm.target': 'This link is for',
  'emailAuth.confirm.notice':
    'The link is only used when you press the button. Continue only if the email above is yours and you just asked for it or were just invited: a link sent by someone else can sign you in to their account.',
  'emailAuth.confirm.cancel': 'Cancel',
  'emailAuth.confirm.conflictTitle': 'You are signed in',
  'emailAuth.confirm.conflictBody':
    'This device is signed in as {who}. Using the link signs that account out, then signs in to the account that received the email.',
  'emailAuth.confirm.someAccount': 'an account',
  'emailAuth.confirm.signOutContinue': 'Sign out and continue',
  'emailAuth.confirm.keepSession': 'Cancel, stay signed in',
  'emailAuth.confirm.offTitle': 'Email links are not enabled',
  'emailAuth.confirm.offBody':
    'This site has not turned on email sign-in, so the link cannot be used. Contact an admin.',
  'emailAuth.confirm.errorTitle': 'The link could not be used',
  'emailAuth.confirm.retry': 'Try again',
  'emailAuth.confirm.invitedHint':
    'If an admin invitation link has expired, ask the admin to send a new one.',
  'emailAuth.confirm.signedOutNote': 'You have been signed out of the previous account.',
  'emailAuth.confirm.doneTitle': 'Confirmed',
  'emailAuth.confirm.doneBody':
    'The link has been used. If asked, also open the link sent to your other email address; then sign in as usual.',
  'emailAuth.confirm.signedIn': 'Signed in: {email}',

  // /signup khi bật xác nhận email
  'emailAuth.signup.checkTitle': 'Check your inbox',
  'emailAuth.signup.checkBody':
    'We sent a confirmation link to {email}. Click the link in the email to activate your account.',

  // Mời qua email (trang Người dùng)
  'emailAuth.invite.button': 'Invite by email',
  'emailAuth.invite.title': 'Invite by email',
  'emailAuth.invite.description':
    'Create the account, then send a link so the invitee sets their own password. No invite code needed, and it works even while sign-up is paused.',
  'emailAuth.invite.email': 'Invitee email',
  'emailAuth.invite.name': 'Display name',
  'emailAuth.invite.role': 'Role',
  'emailAuth.invite.roleHint':
    'To make someone an admin, invite them first, then change their role in the list.',
  'emailAuth.invite.space': 'Add to space',
  'emailAuth.invite.spaceNone': 'None',
  'emailAuth.invite.spaceHint':
    'The invitee joins the member list of the space with the "Viewer" role.',
  'emailAuth.invite.spaceLoading': 'Loading spaces…',
  'emailAuth.invite.delivery': 'Delivery',
  'emailAuth.invite.deliveryEmail': 'Send email',
  'emailAuth.invite.deliveryEmailHint':
    'StudyVault sends an invitation email with a link to set a password.',
  'emailAuth.invite.deliveryEmailOff': 'Not available: the server has no SMTP set up.',
  'emailAuth.invite.deliveryLink': 'Get link',
  'emailAuth.invite.deliveryLinkHint': 'You send the link yourself by message.',
  'emailAuth.invite.checking': 'Checking the email server…',
  'emailAuth.invite.submit': 'Send invitation',
  'emailAuth.invite.exists': 'This email already has an account.',
  'emailAuth.invite.resendExisting': 'Resend invitation link (this person has not activated yet)',
  'emailAuth.invite.sentTitle': 'Invitation sent',
  'emailAuth.invite.sentBody':
    'Email sent to {email}. The link works once, for 1 hour; if it expires, get a new link here.',
  'emailAuth.invite.linkTitle': 'Password setup link',
  'emailAuth.invite.linkBody': 'Send this link privately to {email}.',
  'emailAuth.invite.linkLabel': 'Link',
  'emailAuth.invite.linkWarning':
    'Anyone with this link can set the password for that account. Do not post it in a group chat. The link works once and expires after 1 hour.',
  'emailAuth.invite.emailFailed':
    'The account was created but the email could not be sent ({reason}). Send the link below yourself.',
  'emailAuth.invite.newLink': 'Get a new link',
  'emailAuth.invite.resendEmail': 'Resend email',
  'emailAuth.invite.resent': 'Email resent.',
  'emailAuth.invite.created': 'Account created for {name}.',

  // Lỗi (api/errors.ts)
  'emailAuth.error.smtpNotConfigured':
    'The server is not set up to send email. Use "Get link" instead.',
  'emailAuth.error.userNotFound': 'Account not found.',
  'emailAuth.error.notPending':
    'This account is already in use, so an invitation link cannot be sent. To change this person’s password, use "Reset password" in the user list.',
  'emailAuth.error.invalidDelivery': 'Invalid delivery method.',
  'emailAuth.error.otpExpired': 'The link has expired or has already been used.',
  'emailAuth.error.emailMismatch':
    'The link does not belong to the email shown on it, so it was rejected and you have been signed out. Do not use links sent by someone else.',

  // /help#quen-mat-khau
  'emailAuth.help.title': 'Forgot password, set password',
  'emailAuth.help.forgotOn':
    'Forgot your password: click "Forgot password?" on the sign-in page, enter your email, open the link in the email (works once, for 1 hour) and set a new password.',
  'emailAuth.help.forgotOff':
    'Forgot your password: contact an admin, who will set a temporary password for you.',
  'emailAuth.help.invite':
    'Invited by email: open the link in the email (or in the message an admin sent you) and set your password on the Activate your account page. If the link has expired, ask an admin to send it again.',
  'emailAuth.help.safety':
    'A link in an email works like a key: do not forward it to anyone. StudyVault never asks for your password by email.',
  'emailAuth.help.toForgot': 'Open Forgot password',
} satisfies EnPart<typeof vi>;
