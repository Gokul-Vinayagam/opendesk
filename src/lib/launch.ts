import { importFiles } from './storage';
import { fileRoute } from './fileRoute';
type Queue = { setConsumer: (fn: (event: { files: FileSystemFileHandle[] }) => void) => void };
export function consumeLaunch(navigate: (url: string) => void) {
  if (window.top !== window.self) return;
  const queue = (window as Window & { launchQueue?: Queue }).launchQueue;
  queue?.setConsumer(({ files }) => {
    if (!files?.length) return;
    void Promise.all(files.map((h) => h.getFile()))
      .then(importFiles)
      .then((items) => {
        navigate(items.length === 1 ? fileRoute(items[0]) : '/');
      })
      .catch(() =>
        alert('Unable to open all files. Check All files and import missing copies manually.'),
      );
  });
}
