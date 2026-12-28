import { useEffect, useRef, useState } from 'react';
import {
  getDocument,
  PasswordResponses,
  type PDFDocumentProxy,
  type PDFDocumentLoadingTask,
} from '../../lib/pdfRenderer';
import type { StoredFile } from '../../lib/storage';
interface PasswordRequest {
  update: (password: string) => void;
  incorrect: boolean;
  attempt: number;
}
const friendlyError = (error: unknown): string => {
  const message = error instanceof Error ? error.message : '';
  if (/password|encrypt/i.test(message))
    return 'This PDF could not be unlocked. Check its password and try again.';
  if (/invalid|corrupt|structure|missing|unexpected|end of file/i.test(message))
    return 'This PDF appears damaged or incomplete. Try another copy of the file.';
  return 'This PDF could not be opened. It may use an unsupported format or be damaged.';
};
export function usePdfDocument(file: StoredFile | undefined, onCancel: () => void) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [source, setSource] = useState<Blob>();
  const [error, setError] = useState('');
  const [passwordRequest, setPasswordRequest] = useState<PasswordRequest>();
  const password = useRef('');
  const encrypted = useRef(false);
  const task = useRef<PDFDocumentLoadingTask>();
  const cancelled = useRef(false);
  useEffect(() => {
    if (!file) return;
    let active = true;
    cancelled.current = false;
    password.current = '';
    encrypted.current = false;
    void file.blob
      .arrayBuffer()
      .then((data) => {
        if (!active) return undefined;
        const loading = getDocument({ data: new Uint8Array(data) });
        task.current = loading;
        loading.onPassword = (update: (value: string) => void, reason: number) => {
          if (!active) return;
          encrypted.current = true;
          setPasswordRequest((previous) => ({
            update,
            incorrect: reason === PasswordResponses.INCORRECT_PASSWORD,
            attempt: (previous?.attempt ?? 0) + 1,
          }));
        };
        return loading.promise;
      })
      .then((loaded) => {
        if (!loaded) return;
        if (!active) {
          void task.current?.destroy();
          return;
        }
        setPasswordRequest(undefined);
        setPdf(loaded);
        setSource(file.blob);
        setError('');
      })
      .catch((cause: unknown) => {
        if (active && !cancelled.current) setError(friendlyError(cause));
      });
    return () => {
      active = false;
      void task.current?.destroy();
    };
  }, [file]);
  const submit = (value: string) => {
    password.current = value;
    passwordRequest?.update(value);
    setPasswordRequest(undefined);
  };
  const cancel = () => {
    cancelled.current = true;
    void task.current?.destroy();
    setPasswordRequest(undefined);
    onCancel();
  };
  return { pdf, source, error, passwordRequest, submit, cancel, password, encrypted };
}
