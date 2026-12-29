import { numeral, type NumberStyle } from '../../lib/numbering';
export function runningFooter(
  footer: string,
  numbers: boolean,
  index: number,
  start: number,
  total: number,
  showTotal: boolean,
  format?: NumberStyle,
) {
  return (
    footer +
    (numbers ? '  ' + numeral(index + start, format) + (showTotal ? ' / ' + total : '') : '')
  );
}
