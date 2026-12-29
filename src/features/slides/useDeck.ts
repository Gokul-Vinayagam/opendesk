import { useProject } from '../projects/useProject';
import { readDeck, saveDeck } from './model';
export function useDeck(id: string) {
  return useProject(id, 'slides', 'Presentation', readDeck, saveDeck);
}
