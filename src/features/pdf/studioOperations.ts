import { PDFDocument } from 'pdf-lib';
import { fillFields, readFields } from './formFields';
import { paintMarks } from './paintMarks';
import type { StudioTask, StudioResult } from './studioTypes';
const buffer = (bytes: Uint8Array) => bytes.slice().buffer as ArrayBuffer;
export async function editTask(
  task: Extract<StudioTask, { kind: 'edit' | 'fields' | 'raster' }>,
): Promise<StudioResult> {
  if (task.kind === 'raster') {
    const output = await PDFDocument.create();
    for (const item of task.pages) {
      const image = item.png
        ? await output.embedPng(item.image)
        : await output.embedJpg(item.image);
      output
        .addPage([item.width, item.height])
        .drawImage(image, { x: 0, y: 0, width: item.width, height: item.height });
    }
    return buffer(await output.save());
  }
  const doc = await PDFDocument.load(task.input);
  if (task.kind === 'fields') return readFields(doc);
  if (task.values.length) fillFields(doc, task.values);
  await paintMarks(doc, task.marks);
  if (task.flatten) doc.getForm().flatten({ updateFieldAppearances: false });
  return buffer(await doc.save({ updateFieldAppearances: false }));
}
