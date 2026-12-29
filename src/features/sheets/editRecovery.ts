import { rangeOf } from './model';
interface Edit {
  sheet: string;
  range: string;
  text: string;
}
export function readEdit(id: string): Edit | undefined {
  try {
    const raw = sessionStorage.getItem('sheets-edit-' + id);
    if (!raw) return;
    const e = JSON.parse(raw) as Edit;
    if (typeof e.sheet !== 'string' || typeof e.text !== 'string' || e.text.length > 32767) return;
    rangeOf(e.range);
    return e;
  } catch {
    return;
  }
}
export function writeEdit(id: string, edit: Edit) {
  try {
    sessionStorage.setItem('sheets-edit-' + id, JSON.stringify(edit));
  } catch {
    /* Unload protection remains active if the recovery journal is unavailable. */
  }
}
export function clearEdit(id: string) {
  try {
    sessionStorage.removeItem('sheets-edit-' + id);
  } catch {
    /* The native workbook remains authoritative. */
  }
}
