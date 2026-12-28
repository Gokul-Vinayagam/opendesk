import { convert, table } from './data';
import { addresses, type Sheet } from '../model';
import { changeCells } from '../operations';
export const steps = [
  'Trim spaces',
  'Uppercase',
  'Lowercase',
  'To text',
  'To number',
  'Format as table',
  'Wrap text',
  'Mark bold',
  'Clear formatting',
];
export function recipe(sheet: Sheet, range: string, actions: string[]) {
  if (!actions.length || actions.length > 12 || actions.some((s) => !steps.includes(s)))
    throw Error('Use 1–12 built-in steps.');
  const keys = addresses(range, 10000);
  return actions.reduce((s, step) => {
    if (step === 'Format as table') return table(s, range);
    if (['Wrap text', 'Mark bold', 'Clear formatting'].includes(step))
      return changeCells(s, keys, (c) => ({
        ...c,
        style:
          step === 'Clear formatting'
            ? undefined
            : { ...c.style, [step === 'Wrap text' ? 'wrap' : 'bold']: true },
      }));
    return convert(s, range, step, {});
  }, sheet);
}
