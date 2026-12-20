import { odpExport } from './odpExport';
import { pptxExport } from './pptxExport';
import type { Deck } from './model';
self.onmessage = async (e: MessageEvent<{ deck: Deck; format: 'odp' | 'pptx' }>) => {
  try {
    const result = e.data.format === 'odp' ? odpExport(e.data.deck) : await pptxExport(e.data.deck);
    if (result.byteLength > 30_000_000)
      throw new Error(
        'The export would exceed the 30 MB reopen limit. Split the presentation or save a native copy.',
      );
    self.postMessage({ result }, { transfer: [result] });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Presentation export failed.',
    });
  }
};
