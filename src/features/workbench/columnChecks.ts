export const kinds = {
  required: 'Required value',
  unique: 'Unique value',
  number: 'Decimal number',
  integer: 'Whole number',
  date: 'Date (YYYY-MM-DD)',
  email: 'Email address',
  list: 'Allowed values',
  max: 'Maximum characters',
  minNumber: 'Minimum number',
  maxNumber: 'Maximum number',
} as const;
export type Rule = { column: number; kind: keyof typeof kinds; value: string };
const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const decimal = (value: string) => numeric.test(value) && Number.isFinite(Number(value));
export function hasArgument(kind: Rule['kind']) {
  return ['list', 'max', 'minNumber', 'maxNumber'].includes(kind);
}
export function validRules(raw: unknown, width: number) {
  if (!Array.isArray(raw) || raw.length > 20) throw Error('Choose up to 20 column checks.');
  const used = new Set<string>();
  return raw.map((input: Rule) => {
    if (
      !input ||
      !Number.isInteger(input.column) ||
      input.column < 0 ||
      input.column >= width ||
      typeof input.kind !== 'string' ||
      !Object.hasOwn(kinds, input.kind) ||
      typeof input.value !== 'string' ||
      input.value.length > 500
    )
      throw Error('Check the column and rule.');
    const { column, kind } = input;
    const value = input.value.trim();
    const id = column + '-' + kind;
    if (used.has(id)) throw Error('Remove the existing check for this column first.');
    used.add(id);
    if (kind === 'list' && value.split('|').some((v) => !v.trim()))
      throw Error('Separate nonempty choices with |.');
    if (kind === 'max' && (!/^\d{1,6}$/.test(value) || Number(value) < 1))
      throw Error('Enter a positive character limit.');
    if ((kind === 'minNumber' || kind === 'maxNumber') && !decimal(value))
      throw Error('Enter a numeric limit.');
    return { column, kind, value: hasArgument(kind) ? value : '' };
  });
}
export function readRules(text: string, columns: string[]) {
  if (text.length > 60000) throw Error('Choose a checks file under 60 KB.');
  const data = JSON.parse(text) as { version: number; columns: string[]; checks: unknown };
  if (data?.version !== 1 || JSON.stringify(data.columns) !== JSON.stringify(columns))
    throw Error('Use a checks file with the same column names and order.');
  return validRules(data.checks, columns.length);
}

function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
// Compile once per pass. Each column owns its own duplicate index.
export function compileChecks(rules: Rule[], held?: Set<number>) {
  return rules.map(({ column, kind, value }) => {
    const seen = new Map<string, number>();
    const allowed = new Set(value.split('|').map((v) => v.trim().normalize()));
    const label = 'Column ' + (column + 1) + ' · ';
    return (row: string[], position: number) => {
      const raw = row[column] ?? '',
        s = raw.trim().normalize();
      if (!s) return kind === 'required' ? label + 'Missing value' : '';
      switch (kind) {
        case 'required':
          return '';
        case 'unique': {
          const first = seen.get(s);
          if (first !== undefined) {
            held?.add(first);
            return label + 'Repeated value from row ' + first;
          }
          seen.set(s, position);
          return '';
        }
        case 'number':
          if (decimal(s)) return '';
          break;
        case 'integer':
          if (/^[+-]?\d+$/.test(s)) return '';
          break;
        case 'minNumber':
          if (decimal(s) && Number(s) >= Number(value)) return '';
          break;
        case 'maxNumber':
          if (decimal(s) && Number(s) <= Number(value)) return '';
          break;
        case 'date':
          if (validDate(s)) return '';
          break;
        case 'email':
          if (s.length <= 254 && /^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(s)) return '';
          break;
        case 'list':
          if (allowed.has(s)) return '';
          break;
        case 'max':
          if (
            raw.length <= Number(value) ||
            (raw.length <= 2 * Number(value) && Array.from(raw).length <= Number(value))
          )
            return '';
          break;
      }
      return label + kinds[kind] + (value && kind !== 'list' ? ' ' + value : '');
    };
  });
}

export function loadProfile(raw: string, columns: string[], named: boolean) {
  if (raw.length > 60000) throw Error('Choose a checks file under 60 KB.');
  const data = JSON.parse(raw) as {
    version: number;
    columns: string[];
    key: number;
    checks: unknown;
    named: boolean;
  };
  if (data?.version === 1) return { rules: readRules(raw, columns), key: undefined, moved: false };
  if (
    data?.version !== 2 ||
    !Array.isArray(data.columns) ||
    columns.length !== data.columns.length ||
    typeof data.named !== 'boolean' ||
    named !== data.named ||
    !Number.isInteger(data.key) ||
    data.key < 0 ||
    data.key >= columns.length
  )
    throw Error('Check the key, column names and header settings.');
  const rules = validRules(data.checks, columns.length);
  if (data.columns.every((v, i) => v === columns[i])) return { key: data.key, rules, moved: false };
  const lookup = new Map(columns.map((v, i) => [v, i]));
  if (
    !named ||
    lookup.size !== columns.length ||
    new Set(data.columns).size !== columns.length ||
    data.columns.some((v) => !lookup.has(v))
  )
    throw Error('Match each heading exactly once or restore the original order.');
  const position = (i: number) => lookup.get(data.columns[i])!;
  return {
    key: position(data.key),
    rules: rules.map((r) => ({ ...r, column: position(r.column) })),
    moved: true,
  };
}
