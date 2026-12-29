import { replaceContent, reviewReplacement, ReplacementError } from './replaceContent';
import { editTask } from './studioOperations';
import type { StudioTask } from './studioTypes';
import wasmUrl from '@arshad-shah/qpdf-wasm/qpdf.wasm?url';
self.onmessage = async ({ data: task }: MessageEvent<StudioTask>) => {
  try {
    if (task.kind === 'batchForms') {
      const { filledArchive } = await import('./formBatch');
      const result = await filledArchive(
        task.input,
        task.rows,
        task.start,
        task.flatten,
        task.combined,
      );
      self.postMessage({ result }, { transfer: [result] });
      return;
    }
    if (task.kind === 'reviewReplacement') {
      const report = await reviewReplacement(task.input, task.change);
      self.postMessage({ result: { report } });
      return;
    }
    if (task.kind === 'replace') {
      const result = await replaceContent(task.input, task.change);
      self.postMessage({ result }, { transfer: [result] });
      return;
    }
    if (task.kind === 'edit' || task.kind === 'fields' || task.kind === 'raster') {
      const result = await editTask(task);
      self.postMessage({ result }, result instanceof ArrayBuffer ? { transfer: [result] } : {});
      return;
    }
    const engine = await import('@arshad-shah/qpdf-wasm');
    engine.configure({ wasmUrl });
    const input = new Uint8Array(task.input);
    const output =
      task.kind === 'decrypt'
        ? await engine.decrypt(input, task.password)
        : task.kind === 'optimize'
          ? await engine.optimize(input, {
              compressStreams: true,
              recompressFlate: true,
              objectStreams: 'generate',
              removeUnreferenced: true,
            })
          : await engine.encrypt(input, {
              userPassword: task.options.userPassword,
              ownerPassword: task.options.ownerPassword,
              permissions: {
                print: task.options.print ? 'full' : 'none',
                extract: task.options.copy,
                modify: task.options.modify ? 'all' : 'none',
              },
            });
    if (output.warnings.length)
      throw new Error('This PDF needs repairs. Export was refused to avoid an unreliable result.');
    const result = output.bytes.slice().buffer;
    self.postMessage({ result }, { transfer: [result] });
  } catch (error) {
    if (error instanceof ReplacementError) {
      self.postMessage({ error: 'PDF: ' + error.message });
      return;
    }
    self.postMessage({
      error:
        task.kind === 'replace' || task.kind === 'reviewReplacement'
          ? 'Could not safely replace this content. Check the text, width and page requirements. Use Markup for an overlay or Redact for an image-only copy.'
          : 'Could not process this PDF safely. Check the password, supported field values and PDF structure. Your original is unchanged.',
    });
  }
};
