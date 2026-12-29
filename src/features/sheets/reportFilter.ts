import { utils } from 'xlsx';
import type { Value } from './model';
export type Rule = { column: string; query: string; op: string };
export function compileFilters(rules: Rule[] = [], left: number, right: number) {
  if (!Array.isArray(rules) || rules.length > 8) throw Error('Use up to 8 report filters.');
  return rules.map((rule) => {
    if (
      !rule ||
      typeof rule.column !== 'string' ||
      !/^[A-Z]{1,3}$/.test(rule.column) ||
      typeof rule.query !== 'string' ||
      rule.query.length > 200 ||
      !['equals', 'excludes', 'contains', 'at least', 'at most', 'blank', 'not blank'].includes(
        rule.op,
      )
    )
      throw Error('Check the report filters.');
    const c = utils.decode_col(rule.column),
      target = rule.query.toLowerCase();
    if (c < left || c > right) throw Error('Filter columns must be inside the pivot range.');
    if (rule.op.startsWith('at ') && (!target.trim() || !Number.isFinite(Number(target))))
      throw Error('Enter a number to filter by amount.');
    return (read: (index: number) => Value) => {
      const value = read(c),
        s = String(value).toLowerCase();
      switch (rule.op) {
        case 'contains':
          return s.includes(target);
        case 'excludes':
          return s !== target;
        case 'at least':
          return s.trim() !== '' && Number(value) >= Number(target);
        case 'at most':
          return s.trim() !== '' && Number(value) <= Number(target);
        case 'blank':
          return !s.trim();
        case 'not blank':
          return !!s.trim();
        default:
          return s === target;
      }
    };
  });
}
