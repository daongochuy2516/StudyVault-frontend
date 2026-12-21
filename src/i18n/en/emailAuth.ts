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
  'emailAuth.welcome.title': 'Welcome to StudyVault',
  'emailAuth.welcome.subtitle':
    'Set a password so you can sign in with your email and password next time. This step is required.',
  'emailAuth.welcome.hello': 'Hello {name}!',
  'emailAuth.welcome.submit': 'Set password and start',
  'emailAuth.welcome.success': 'Password set. Welcome!',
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

  // /help#quen-mat-khau
  'emailAuth.help.title': 'Forgot password, set password',
  'emailAuth.help.forgotOn':
    'Forgot your password: click "Forgot password?" on the sign-in page, enter your email, open the link in the email (works once, for 1 hour) and set a new password.',
  'emailAuth.help.forgotOff':
    'Forgot your password: contact an admin, who will set a temporary password for you.',
  'emailAuth.help.invite':
    'Invited by email: open the link in the email (or in the message an admin sent you) and set your password on the Welcome page. If the link has expired, ask an admin to send it again.',
  'emailAuth.help.safety':
    'A link in an email works like a key: do not forward it to anyone. StudyVault never asks for your password by email.',
  'emailAuth.help.toForgot': 'Open Forgot password',
} satisfies EnPart<typeof vi>;
