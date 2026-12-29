import { useProject } from '../projects/useProject';
import { saveBook } from './model';
import { readNative } from './validate';
export function useBook(id: string) {
  return useProject(id, 'sheets', 'Workbook', readNative, saveBook);
}
