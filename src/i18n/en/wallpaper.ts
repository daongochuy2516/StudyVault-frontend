import type { wallpaper as vi } from '../vi/wallpaper';
import type { EnPart } from './types';

export const wallpaper = {
  'wallpaper.menu': 'Wallpaper…',
  'wallpaper.title': 'Wallpaper',
  'wallpaper.accountNote':
    'Up to {max} images, saved in your account and shown on every device you sign in to. Only you can see them.',
  'wallpaper.guestNote':
    'The image is saved in this browser only, one at a time. Sign in to save up to {max} images in your account.',
  'wallpaper.choices': 'Choose a wallpaper',
  'wallpaper.none': 'None',
  'wallpaper.image': 'Image {n}',
  'wallpaper.guestImage': 'Your image',
  'wallpaper.imageMissing': 'Could not load the image',
  'wallpaper.add': 'Add image ({count}/{max})',
  'wallpaper.addGuest': 'Choose image',
  'wallpaper.replaceGuest': 'Change image',
  'wallpaper.preparing': 'Processing image…',
  'wallpaper.uploading': 'Uploading {pct}%',
  'wallpaper.full': 'You already have {max} images. Delete one to add another.',
  'wallpaper.remove': 'Delete {name}',
  'wallpaper.removeTitle': 'Delete this wallpaper?',
  'wallpaper.removeBody':
    'The image is permanently deleted from your account. Upload it again if you want it back.',
  'wallpaper.removeGuestBody': 'The image is deleted from this browser.',
  'wallpaper.removeConfirm': 'Delete image',
  'wallpaper.preview': 'Preview',
  'wallpaper.previewText': 'Text on the page will look like this.',
  'wallpaper.cover': 'Overlay',
  'wallpaper.coverHint': 'More overlay makes text easier to read and the image fainter.',
  'wallpaper.blur': 'Blur',
  'wallpaper.accountButton': 'Choose wallpaper',
  'wallpaper.error.notImage': 'Could not read this image. Use a JPG, PNG or WebP image.',
  'wallpaper.error.full': 'You already have 5 images. Delete one and try again.',
  'wallpaper.error.slotTaken': 'Another device just added an image in this slot. Try again.',
  'wallpaper.error.storageFull':
    'The browser has no room left for the image. Choose a smaller one, or sign in to save it in your account.',
} satisfies EnPart<typeof vi>;
