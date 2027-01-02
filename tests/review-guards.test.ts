import { expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { native } from '../src/features/workbench/review/native';
import { pdf } from '../src/features/workbench/review/pdf';
import { createTextFile, putFile } from '../src/lib/storage';
import { compare, pushUpdate } from '../src/features/workbench/deviceUpdate';
import { digest } from '../src/features/workbench/snapshot';

it('keeps only unambiguous corrections after a scan gains a line', async () => {
  const make = (lines: string[]) =>
    new Blob([
      JSON.stringify({
        id: 'scan',
        version: 1,
        languages: ['eng'],
        pages: [
          {
            id: 'one',
            number: 1,
            source: 'asset',
            lines: lines.map((text) => ({
              text,
              original: text[0],
              box: { x0: 2, y0: 3, x1: 4, y1: 5 },
            })),
          },
        ],
      }),
    ]);
  const result = await native({
    id: 'copy',
    name: 'Scan',
    left: make(['A', 'B', 'C']),
    right: make(['New', 'A1', 'B1', 'B2', 'C1']),
    ext: 'ocr',
    chosen: [0],
  });
  expect(result.items.map((i) => i.after)).toEqual(['A1', 'C1']);
  expect(
    JSON.parse(await result.blob!.text()).pages[0].lines.map((v: { text: string }) => v.text),
  ).toEqual(['A1', 'B', 'C']);
});
it('flags incompatible incoming form answers in the preview and blocks applying them', async () => {
  async function form(value: string, limit: number) {
    const d = await PDFDocument.create();
    const f = d.getForm().createTextField('Code');
    f.setMaxLength(limit);
    f.setText(value);
    f.addToPage(d.addPage());
    return new Blob([(await d.save()).slice().buffer]);
  }
  const job = {
    id: 'copy',
    name: 'Forms',
    ext: 'pdf',
    left: await form('A', 1),
    right: await form('123', 3),
  };
  expect((await pdf(job)).items[0].flags).toContain('too long');
  await expect(pdf({ ...job, chosen: [0] })).rejects.toThrow(/too long/);
});
it('cancels without a device read and aborts a manual write when the local file changes', async () => {
  const f = createTextFile('sync.txt');
  const store = (v: string) =>
    putFile({ ...f, blob: new Blob([v]), size: v.length, revision: crypto.randomUUID() });
  await store('workspace');
  const file = new File(['old'], f.name),
    close = vi.fn(),
    abort = vi.fn(async () => {}),
    getFile = vi.fn(async () => file);
  const handle = {
    name: f.name,
    getFile,
    createWritable: async () => ({
      write: async () => {
        await store('newer');
      },
      close,
      abort,
    }),
  } as unknown as FileSystemFileHandle;
  const binding = { id: f.id, base: await digest(file), handle };
  const stop = new AbortController();
  stop.abort();
  await expect(compare(binding, stop.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(getFile).not.toHaveBeenCalled();
  await expect(pushUpdate(binding, 'stale')).rejects.toThrow(/changed/);
  await expect(pushUpdate(binding)).rejects.toThrow(/changed/);
  expect(close).not.toHaveBeenCalled();
  expect(abort).toHaveBeenCalledOnce();
});
