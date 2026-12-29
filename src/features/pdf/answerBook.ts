import type { FormField } from './studioTypes';
import { blankBook, address } from '../sheets/model';
import { choiceInput } from '../sheets/cellRules';
import { readNative } from '../sheets/validate';
export function answerBook(fields: FormField[], prefill = false) {
  const book = blankBook('Form answers'),
    sheet = book.sheets[0];
  const editable = fields.filter((f) => !f.readOnly && f.kind !== 'unsupported');
  if (
    !editable.length ||
    editable.length > 1000 ||
    new Set(editable.map((f) => f.name)).size !== editable.length
  )
    throw Error('Use 1–1,000 editable fields with unique names.');
  sheet.name = 'Answers';
  sheet.freeze = 1;
  sheet.cols = Math.max(sheet.cols, editable.length);
  for (const [i, f] of editable.entries()) {
    const values = f.kind === 'checkbox' ? ['Yes', 'No'] : f.options;
    const multiple = f.kind === 'dropdown' && f.multi;
    const info = [
      f.kind,
      f.required ? 'Required' : 'Optional',
      f.maxLength ? 'Maximum ' + f.maxLength + ' characters' : '',
      multiple ? 'Separate choices with |' : '',
      values.join(' · '),
    ]
      .filter(Boolean)
      .join(' · ');
    sheet.cells[address(0, i)] = {
      input: choiceInput(f.name),
      style: { bold: true, background: f.required ? '#ffe8bc' : '#dceee4' },
      comment: info.slice(0, 1000),
    };
    sheet.widths[i] = Math.min(350, Math.max(140, 10 * f.name.length + 24));
    if (!multiple && values.length && values.length <= 100)
      sheet.rules.push({ range: address(1, i) + ':' + address(50, i), kind: 'list', values });
    if (prefill) {
      const v = Array.isArray(f.value)
        ? f.value.join('|')
        : typeof f.value === 'boolean'
          ? f.value
            ? 'Yes'
            : 'No'
          : f.value;
      if (v) sheet.cells[address(1, i)] = { input: choiceInput(v) };
    }
  }
  return readNative(JSON.stringify(book));
}
