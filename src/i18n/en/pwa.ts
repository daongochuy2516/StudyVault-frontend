import type { pwa as vi } from '../vi/pwa';
import type { EnPart } from './types';

export const pwa = {
  'pwa.update.title': 'Update available',
  'pwa.update.body': 'StudyVault has been updated. Reload to use the new version.',
  'pwa.update.reload': 'Reload',
  'pwa.update.later': 'Later',

  'pwa.offline.banner':
    'Using the copy saved at {time} on {date} because the server cannot be reached. The page will fetch the latest version when you are back online.',
  'pwa.offline.spaceNote':
    'Cannot reach the server: only quizzes you have opened on this device are available. The full content appears when you are back online.',
  'pwa.offline.savedAt': 'Saved at {time} on {date}',
  'pwa.library.open': 'Offline · {n|# saved quiz|# saved quizzes}',
  'pwa.library.title': 'Quizzes saved on this device',
  'pwa.library.body':
    'You are offline: you can still take the quizzes below. Every page works normally once you are back online.',

  'help.pwa.title': 'Install on your home screen',
  'help.pwa.intro':
    'StudyVault can be installed like an app: its own icon, full screen, no address bar.',
  'help.pwa.android':
    'Android (Chrome): open the site, tap the ⋮ menu and choose "Add to Home screen" or "Install app".',
  'help.pwa.ios':
    'iPhone, iPad (Safari): tap the Share button and choose "Add to Home Screen". Other browsers on iOS may not have this option.',
  'help.pwa.desktop':
    'Computer (Chrome, Edge): click the install icon at the end of the address bar, or menu → "Install StudyVault".',
  'help.pwa.offlineTitle': 'Take quizzes offline',
  'help.pwa.offline':
    'Quizzes you open while online are saved on this device. When offline, press the "Offline · … saved quizzes" button at the bottom (or reopen the quiz link or its space page) to continue; the quiz page shows "Using the copy saved at …".',
  'help.pwa.limits':
    'Each person can save up to 20 recently used quizzes, each kept for 30 days. Lessons, PDFs, HTML pages and the home page still need a connection.',
  'help.pwa.identity':
    'Saved copies are kept per person: other accounts or guests on the same device cannot see yours. Signing out deletes your saved copies on that device.',
  'help.pwa.stale':
    'While offline, the site cannot tell whether you still have access: a saved copy works until the next time you open it online. If by then the space’s password has changed or you no longer have access, the saved copy is deleted.',
  'help.pwa.progress':
    'If the quiz page was opened with your account before going offline, your attempts are kept on the device and sent when you are back online. If you reopen the page while offline, results are saved only on the device, like a guest’s.',
  'help.pwa.update':
    'When a new version of the site is available, an "Update available · Reload" card appears at the bottom. If you are taking a quiz, the card waits until you finish.',
} satisfies EnPart<typeof vi>;
