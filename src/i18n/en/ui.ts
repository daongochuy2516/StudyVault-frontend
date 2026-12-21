import type { ui as vi } from '../vi/ui';
import type { EnPart } from './types';

export const ui = {
  'ui.close': 'Close',
  'ui.cancel': 'Cancel',
  'ui.loading': 'Loading…',
  'ui.password.show': 'Show password',
  'ui.password.hide': 'Hide password',
  'ui.confirm.typeToConfirm': 'Type “{text}” to confirm',
  'ui.select.placeholder': 'Select…',
  'ui.select.empty': 'No options',
  'ui.toast.region': 'Notifications',
  'ui.toast.dismiss': 'Dismiss notification',
  'ui.loadError.title': 'Could not load data',
  'ui.loadError.message': 'Check your connection and try again.',
  'ui.loadError.retry': 'Try again',
} satisfies EnPart<typeof vi>;
