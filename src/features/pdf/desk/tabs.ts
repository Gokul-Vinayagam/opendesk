export const tabs: Record<string, string[][]> = {
  Home: [],
  Edit: [
    ['Edit content', 'Add text', 'Insert picture', 'Insert table'],
    ['OCR PDF', 'Smart enhance', 'Wipe off', 'Shapes', 'Stamp'],
    ['Link', 'Audio', 'Video', 'Add bookmark'],
    [
      'Crop pages',
      'Split in half',
      'Watermark',
      'Delete watermark',
      'Background',
      'Page numbers',
      'Header and footer',
      'Bates numbering',
    ],
  ],
  Page: [
    ['Insert blank', 'Import page', 'Collage', 'Delete range', 'Extract pages', 'Replace page'],
    ['Crop pages', 'Split in half', 'Combine pages', 'Page size', 'Straighten pages'],
    ['Reverse pages', 'Table of contents', 'Rotate left', 'Rotate range', 'Rotate all'],
  ],
  Comment: [
    [
      'Highlight text',
      'Highlight area',
      'Draw',
      'Text box',
      'Callout',
      'Shapes',
      'Note',
      'Underline',
      'Strikethrough',
    ],
    ['Replace text', 'Insert text', 'Attachment', 'Measure'],
    ['Note mode', 'Hide comments', 'Manage comments', 'Export comments', 'Import comments'],
    ['Compare', 'Auto scroll', 'Read aloud'],
  ],
  Tool: [
    ['Print', 'Batch print', 'Batch rename', 'Screen recorder'],
    ['Compress', 'Proofread', 'Translate', 'Snip and pin', 'Find and replace', 'Extract text'],
    ['Bookmarks', 'Cross-references', 'Attachments', 'Layers', 'File properties', 'Read mode'],
  ],
  'Fill & Sign': [
    [
      'Check fields',
      'Detect fields',
      'Fill form',
      'Create field',
      'Edit field',
      'Highlight fields',
      'Clear fields',
      'Flatten fields',
    ],
    ['Add signature', 'Add initials', 'Date and time'],
    ['Sign with certificate', 'Request signatures', 'Signature status'],
  ],
  Protect: [
    [
      'Encrypt',
      'Sign with certificate',
      'Signature field',
      'Date and time',
      'Certificates',
      'Validate signature',
    ],
    ['Watermark', 'Mark for redaction', 'Remove hidden data'],
  ],
  Convert: [
    ['PDF to Word', 'PDF to Excel', 'PDF to PPT', 'PDF to image', 'PDF to TXT'],
    ['Photo to PDF', 'To scanned PDF'],
    [
      'Extract text',
      'Extract pages',
      'Extract table',
      'Extract image',
      'Recognize scans',
      'Converter',
    ],
  ],
};
export function available(name: string) {
  if (name === 'Screen recorder')
    return (
      typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
    );
  if (name === 'Translate') return 'Translator' in window;
  return true;
}
