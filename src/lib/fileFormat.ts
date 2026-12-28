import type { FileInfo } from './storage';
const formatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
export const dateLabel = (date: number) => formatter.format(date);
export const fileSize = (size: number) =>
  size < 1024
    ? `${size} B`
    : size < 1024 * 1024
      ? `${(size / 1024).toFixed(1)} KB`
      : `${(size / 1024 / 1024).toFixed(1)} MB`;
export const editable = (file: FileInfo) =>
  file.type === 'text/plain' || /\.(txt|md|csv)$/i.test(file.name);
