import type { StoredFile } from './storage';
import { documentUrl } from './documentUrl';
export function fileRoute(file: StoredFile) {
  if (file.type === 'application/x-opendesk-writer+json' || /\.opendoc$/i.test(file.name))
    return '/writer/?id=' + encodeURIComponent(file.id);
  if (/\.(docx|html?)$/i.test(file.name)) return '/writer/?source=' + encodeURIComponent(file.id);
  if (file.type === 'application/x-opendesk-ocr+json')
    return '/ocr/?id=' + encodeURIComponent(file.id);
  return documentUrl(
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name) ? 'pdf' : 'file',
    file.id,
  );
}
