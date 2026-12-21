import type { quizMedia as vi } from '../vi/quizMedia';
import type { EnPart } from './types';

export const quizMedia = {
  'quizMedia.insert.button': 'Insert image',
  'quizMedia.insert.buttonFor': 'Insert image into {field}',
  'quizMedia.insert.title': 'Insert image',
  'quizMedia.insert.description':
    'Uploaded images are scaled down (longest side at most 2000 px), converted to WebP and belong to this quiz only.',
  'quizMedia.insert.upload': 'Upload from device',
  'quizMedia.insert.existing': 'Available images',
  'quizMedia.insert.none': 'No images this quiz can use yet.',
  'quizMedia.insert.loading': 'Loading images…',
  'quizMedia.insert.shared': 'Shared',
  'quizMedia.insert.own': 'This quiz',
  'quizMedia.insert.pick': 'Insert “{name}”',
  'quizMedia.insert.uploaded': 'Uploaded and inserted “{name}”.',
  'quizMedia.insert.reused': 'This image already exists, inserted “{name}” again.',
  'quizMedia.insert.inserted': 'Inserted “{name}”.',
  'quizMedia.insert.failed': 'Could not insert “{name}”: {reason}',
  'quizMedia.insert.unnamed': 'image',
  'quizMedia.insert.secretHint':
    'Exam-only quiz: shared space images can be seen by anyone who can open the space, even before submitting. Explanations should only use images of this quiz (images uploaded here always are).',
  'quizMedia.editor.sharedExplanation':
    'This quiz is exam-only but the explanation uses shared space images: {list}. Shared images can be seen before submitting; if an image gives the answer away, delete that image line and press "Insert image" to upload it as an image of this quiz.',
  'quizMedia.wizard.title': 'Images in the quiz',
  'quizMedia.wizard.noTarget':
    'Choose the target quiz (or the space of the new quiz) to see which images already exist.',
  'quizMedia.wizard.allPresent': 'All images the quiz uses are here ({count}).',
  'quizMedia.wizard.missing':
    '{count|# image is|# images are} missing. Pick a file for each name below (the AI lists them under "Images to upload"); they are uploaded when you press Save, once the target quiz exists.',
  'quizMedia.wizard.pick': 'Pick image',
  'quizMedia.wizard.replace': 'Change image',
  'quizMedia.wizard.remove': 'Remove image “{name}”',
  'quizMedia.wizard.pending': 'Uploads on save',
  'quizMedia.wizard.badName': 'Invalid name, fix it in the JSON',
  'quizMedia.wizard.takenByOther': 'This name belongs to another item, rename it in the JSON',
  'quizMedia.wizard.memoryOnly':
    'Picked images live only in this tab: after a reload you have to pick them again.',
  'quizMedia.wizard.optional':
    'You can save with images missing: those spots will show no image. To add one later, open the question in the quiz editor, press "Insert image" to add a new image and delete the old image line.',
  'quizMedia.save.pending':
    '{count|# picked image|# picked images} will be uploaded before the questions are imported.',
  'quizMedia.save.uploading': 'Uploading images ({done}/{total})…',
  'quizMedia.save.uploadFailed':
    'Could not upload “{name}”: {reason}. The questions were not imported; press Save to try again.',
  'quizMedia.save.nameTaken':
    'The image name “{name}” already belongs to another item in this space. The questions were not imported; rename the image in the JSON and paste again, or remove the picked file in the Check step.',
} satisfies EnPart<typeof vi>;
