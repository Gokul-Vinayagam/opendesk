import type { FileInfo } from './storage';
import { documentUrl } from './documentUrl';
export function fileRoute(file: FileInfo) {
  if (/\.(ppt|pptx|odp)$/i.test(file.name)) return '/slides/?source=' + encodeURIComponent(file.id);
  if (/\.openslides$/i.test(file.name)) return '/slides/?id=' + encodeURIComponent(file.id);
  if (file.type === 'application/x-opendesk-sheets+json' || /\.opensheet$/i.test(file.name))
    return '/sheets/?id=' + encodeURIComponent(file.id);
  if (/\.(xlsx|xls|ods|csv|tsv)$/i.test(file.name))
    return '/sheets/?source=' + encodeURIComponent(file.id);
  if (file.type === 'application/x-opendesk-writer+json' || /\.opendoc$/i.test(file.name))
    return '/writer/?id=' + encodeURIComponent(file.id);
  if (/\.(docx|odt|rtf|html?)$/i.test(file.name))
    return '/writer/?source=' + encodeURIComponent(file.id);
  if (file.type === 'application/x-opendesk-ocr+json')
    return '/ocr/?id=' + encodeURIComponent(file.id);
  return documentUrl(
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name) ? 'pdf' : 'file',
    file.id,
  );
}
