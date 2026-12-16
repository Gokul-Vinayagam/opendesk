import { addresses, type Sheet, type Results } from './model';
export default function Sparkline({
  range,
  sheet,
  values,
}: {
  range: string;
  sheet: Sheet;
  values: Results;
}) {
  const numbers = addresses(range, 1000).map((k) => Number(values[sheet.id]?.[k] ?? 0));
  const low = Math.min(...numbers),
    high = Math.max(...numbers);
  const points = numbers
    .map(
      (v, i) =>
        `${(i * 100) / Math.max(1, numbers.length - 1)},${26 - ((v - low) * 24) / Math.max(1, high - low)}`,
    )
    .join(' ');
  return (
    <svg
      viewBox="0 0 100 30"
      role="img"
      aria-label={'Sparkline: ' + numbers.join(', ')}
      width="100%"
      height="30"
    >
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
