export function runningFooter(
  footer: string,
  numbers: boolean,
  index: number,
  start: number,
  total: number,
  showTotal: boolean,
) {
  return footer + (numbers ? '  ' + (index + start) + (showTotal ? ' / ' + total : '') : '');
}
