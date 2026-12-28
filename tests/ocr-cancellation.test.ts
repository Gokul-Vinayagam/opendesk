import { expect, it, vi } from 'vitest';
import { saveAsset } from '../src/features/ocr/assets';
import { defaults, type OcrPage } from '../src/features/ocr/types';
const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../src/lib/pdfRenderer', () => ({ getDocument: mocks.load, GlobalWorkerOptions: {} }));
import { renderSource } from '../src/features/ocr/import';
it('releases the raster queue when a cancelled PDF load and its destroy promise never settle', async () => {
  const source = await saveAsset(new Blob(['PDF source'], { type: 'application/pdf' }));
  const page: OcrPage = {
    id: 'page',
    source,
    name: 'scan.pdf',
    number: 1,
    selected: true,
    settings: defaults,
  };
  const never = () => new Promise<never>(() => {});
  let started: () => void = () => {};
  const loading = new Promise<void>((resolve) => {
    started = resolve;
  });
  mocks.load.mockImplementationOnce(() => {
    started();
    return { promise: never(), destroy: never };
  });
  const controller = new AbortController();
  const first = renderSource(page, controller.signal);
  const cancelled = expect(first).rejects.toMatchObject({ name: 'AbortError' });
  await loading;
  controller.abort();
  await cancelled;
  mocks.load.mockImplementationOnce(() => ({
    promise: Promise.reject(new Error('Next PDF reached')),
    destroy: never,
  }));
  await expect(renderSource(page, new AbortController().signal)).rejects.toThrow(
    'Next PDF reached',
  );
  expect(mocks.load).toHaveBeenCalledTimes(2);
});
