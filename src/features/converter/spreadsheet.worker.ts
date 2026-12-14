import { convertSheet } from './spreadsheets';
import type { Format, Options } from './types';
self.onmessage = ({
  data,
}: MessageEvent<{ data: ArrayBuffer; source: Format; target: Format; options: Options }>) => {
  try {
    self.postMessage({ progress: 'Reading and validating worksheets…' });
    self.postMessage({ result: convertSheet(data.data, data.source, data.target, data.options) });
  } catch (e) {
    self.postMessage({
      error: e instanceof Error ? e.message : 'This workbook is corrupt, encrypted or unsupported.',
    });
  }
};
