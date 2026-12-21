export const textLabel: Record<string, string> = {
  'Add bookmark': 'Bookmark title',
  'Create field': 'Field name',
  'Edit field': 'Existing field name',
  'Header and footer': 'Header',
  'Bates numbering': 'Prefix',
  Link: 'Web address',
  Watermark: 'Watermark text',
  'Insert table': 'Rows separated by lines, columns by tabs or commas',
  'Table of contents': 'Optional titles in page order, one per line',
  'Sign with certificate': 'Reason for signing',
};
export const amount: Record<string, string> = {
  'Import page': 'Source page',
  'Replace page': 'Source page',
  'Page numbers': 'Start at',
  'Bates numbering': 'Start at',
  'Crop pages': 'Trim each side (pt)',
};
export const notes: Record<string, string> = {
  'Crop pages': 'Cropping only hides content. Use Redact to remove it.',
  'Split in half': 'Creates two cropped views per selected page. Underlying content remains.',
  'Page size':
    'Scales upright content proportionally to a portrait sheet. Offset boxes and annotations are unsupported.',
  'Delete watermark': 'Removes only watermarks inserted by OpenDesk.',
  Background: 'Applies a tint over page artwork using Multiply.',
  Link: 'Places a clickable rectangle over existing content. Only HTTP and HTTPS are accepted.',
  'Create field':
    'Use percentages from the upper left of an upright page. Open the copy to fill the field.',
  'Header and footer':
    'Use {page} and {pages} for page numbering. Labels use the original page axes.',
  'Table of contents':
    'Inserts a linked contents section at the start. Blank titles use page numbers.',
  'Sign with certificate':
    'Uses an RSA certificate and matching unencrypted PKCS#8 key locally in this tab. Keys are never saved by OpenDesk. The signing time comes from your device. A trusted timestamp and identity checks require separate services.',
};
