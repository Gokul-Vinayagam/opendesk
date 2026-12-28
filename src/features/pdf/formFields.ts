import { PDFName } from 'pdf-lib';
import {
  PDFCheckBox,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  type PDFDocument,
} from 'pdf-lib';
import type { FormField, FormValue } from './studioTypes';
export function readFields(doc: PDFDocument): FormField[] {
  if (doc.catalog.getAcroForm()?.dict.has(PDFName.of('XFA'))) throw Error('XFA is unsupported.');
  const form = doc.getForm();
  if (form.hasXFA()) throw new Error('XFA forms are unsupported. Use a standard AcroForm PDF.');
  return form.getFields().map((field) => {
    const common = {
      required: field.isRequired(),
      name: field.getName(),
      readOnly: field.isReadOnly(),
      options: [] as string[],
    };
    if (field instanceof PDFTextField)
      return {
        ...common,
        kind: 'text',
        multiline: field.isMultiline(),
        maxLength: field.getMaxLength(),
        value: field.getText() ?? '',
      };
    if (field instanceof PDFCheckBox)
      return { ...common, kind: 'checkbox', value: field.isChecked() };
    if (field instanceof PDFRadioGroup)
      return {
        ...common,
        kind: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
      };
    if (field instanceof PDFDropdown || field instanceof PDFOptionList)
      return {
        ...common,
        kind: 'dropdown',
        multi: field.isMultiselect(),
        value: field.getSelected(),
        options: field.getOptions(),
      };
    return { ...common, kind: 'unsupported', value: '' };
  });
}
export function fillFields(doc: PDFDocument, values: FormValue[]) {
  if (doc.catalog.getAcroForm()?.dict.has(PDFName.of('XFA'))) throw Error('XFA is unsupported.');
  const form = doc.getForm();
  if (form.hasXFA()) throw new Error('XFA forms cannot be edited safely.');
  for (const { name, value } of values) {
    const field = form.getField(name);
    if (field.isReadOnly()) throw new Error('A read-only field cannot be changed.');
    if (field instanceof PDFTextField && typeof value === 'string') field.setText(value);
    else if (field instanceof PDFCheckBox && typeof value === 'boolean') {
      if (value) field.check();
      else field.uncheck();
    } else if (field instanceof PDFRadioGroup && typeof value === 'string') {
      if (value) field.select(value);
      else field.clear();
    } else if (
      (field instanceof PDFDropdown || field instanceof PDFOptionList) &&
      Array.isArray(value)
    ) {
      if (
        (value.length > 1 && !field.isMultiselect()) ||
        value.some((v) => !field.getOptions().includes(v))
      )
        throw Error('Choose listed options.');
      if (value.length) field.select(value);
      else field.clear();
    } else throw new Error('This field type is not supported.');
  }
  if (values.length) form.updateFieldAppearances();
}
