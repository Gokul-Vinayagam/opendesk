export const formats = [
  'decimal',
  'lowerRoman',
  'upperRoman',
  'lowerLetter',
  'upperLetter',
] as const;
export type NumberStyle = (typeof formats)[number];
export function numberStyle(s?: string): NumberStyle {
  return formats.find((f) => s === f) ?? 'decimal';
}
export function numeral(n: number, style: NumberStyle = 'decimal') {
  if (style === 'decimal' || !Number.isInteger(n) || n < 1 || n > 32767) return String(n);
  let result = '';
  if (style.endsWith('Roman')) {
    for (const [base, token] of [
      [1000, 'M'],
      [900, 'CM'],
      [500, 'D'],
      [400, 'CD'],
      [100, 'C'],
      [90, 'XC'],
      [50, 'L'],
      [40, 'XL'],
      [10, 'X'],
      [9, 'IX'],
      [5, 'V'],
      [4, 'IV'],
      [1, 'I'],
    ] as const) {
      result += token.repeat(Math.floor(n / base));
      n %= base;
    }
  } else {
    while (n > 0) {
      n--;
      result = String.fromCharCode(65 + (n % 26)) + result;
      n = Math.floor(n / 26);
    }
  }
  return style.startsWith('lower') ? result.toLowerCase() : result;
}
