import { FilePenLine, Table2, Presentation, FileText, ScanText, Repeat2 } from 'lucide-react';
export const studios = {
  writer: ['Writer', 'Documents', FilePenLine],
  sheets: ['Sheets', 'Workbooks', Table2],
  slides: ['Slides', 'Presentations', Presentation],
  pdf: ['PDF Studio', 'Edit and sign', FileText],
  ocr: ['OCR Studio', 'Scan to text', ScanText],
  convert: ['Converter', 'Change formats', Repeat2],
} as const;
export type Studio = keyof typeof studios;
export const studioKeys = Object.keys(studios) as Studio[];
