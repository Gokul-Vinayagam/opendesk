import { makePdf } from './pages';
import type { Request } from './types';
self.onmessage = async ({ data }: { data: { input: ArrayBuffer; request: Request } }) => {
  try {
    const result = await makePdf(data.input, data.request);
    self.postMessage({ result }, { transfer: [result] });
  } catch (e) {
    self.postMessage({
      error:
        e instanceof Error && e.message.startsWith('PDF: ')
          ? e.message
          : 'PDF: Unable to create this copy. Check the input, page structure and text. Use Latin characters for printed labels.',
    });
  }
};
