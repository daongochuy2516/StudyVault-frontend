import type { language as vi } from '../vi/language';
import type { EnPart, SameAsVi } from './types';

export const language = {
  'language.label': 'Language',
  'language.vi': 'Tiếng Việt',
  'language.en': 'English',
  'language.switchTo': 'Switch language to {name}',
  'language.loadFailed': 'Could not load the English version. Check your connection and try again.',
  'language.unsaved.title': 'Change language with unsaved changes?',
  'language.unsaved.body':
    'This page has unsaved changes. Changing the language reloads the interface and discards them.',
  'language.unsaved.confirm': 'Change anyway',
  'language.unsaved.stay': 'Stay',
} satisfies EnPart<typeof vi>;

// Tên ngôn ngữ viết bằng chính ngôn ngữ đó.
export const identical: SameAsVi<typeof vi> = ['language.vi', 'language.en'];
