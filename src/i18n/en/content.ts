import type { content as vi } from '../vi/content';
import type { EnPart } from './types';

export const content = {
  'content.footnotes': 'Footnotes',
  'content.footnoteBack': 'Back to content',
  'content.opensInNewTab': '(opens in a new tab)',
  'content.externalImage': 'External image: {alt}',
  'content.externalImageNoAlt': 'Image on an external site',
  'content.mathError': 'Invalid TeX syntax in formula',

  'color.indigo': 'Indigo',
  'color.emerald': 'Emerald',
  'color.rose': 'Rose',
  'color.amber': 'Amber',
  'color.sky': 'Sky blue',
  'color.violet': 'Violet',
  'color.teal': 'Teal',
  'color.orange': 'Orange',
} satisfies EnPart<typeof vi>;
