import type { common as vi } from '../vi/common';
import type { EnPart, SameAsVi } from './types';

export const common = {
  'app.name': 'StudyVault',
  'app.tagline': 'Quizzes, lessons and study materials in one place.',
  'nav.home': 'Home',
  'nav.login': 'Sign in',
  'nav.skipToContent': 'Skip to content',
  'theme.menu': 'Theme: {current}',
  'theme.menuLabel': 'Choose theme',
  'theme.heading': 'Theme',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'theme.system': 'System',
  'home.title': 'Study materials',
  'home.empty': 'No public materials yet.',
  'home.notConfigured':
    'Supabase is not connected. Copy .env.example to .env.local and fill in the URL and publishable key.',
  'login.title': 'Sign in',
  'login.comingSoon': 'Sign-in arrives in Phase 1.',
  'notFound.title': 'Page not found',
  'notFound.body': 'This link does not exist or has changed.',
  'notFound.back': 'Back to home',
  'routeError.title': 'Something went wrong',
  'routeError.body': 'This page failed to display. Reloading usually fixes it.',
  'routeError.updateTitle': 'StudyVault has been updated',
  'routeError.updateBody':
    'This tab is running an old version and is missing files. Reload to get the new one.',
  'routeError.reload': 'Reload',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = ['app.name'];
