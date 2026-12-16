import { pptxExport } from './pptxExport';
import type { Deck } from './model';
self.onmessage = async (e: MessageEvent<Deck>) => {
  try {
    const result = await pptxExport(e.data);
    self.postMessage({ result }, { transfer: [result] });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Presentation export failed.',
    });
  }
};
