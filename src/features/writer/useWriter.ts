import { useProject } from '../projects/useProject';
import { readWriter, saveWriter } from './model';
export function useWriter(id: string) {
  return useProject(id, 'writer', 'Writer document', readWriter, saveWriter);
}
