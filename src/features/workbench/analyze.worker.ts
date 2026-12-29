import { evidence } from './evidence';
import { brief } from './brief';
import { analyze } from './analysis';
self.onmessage = ({ data }: { data: { text: string; query: string; mode: number } }) => {
  try {
    const { text, query, mode } = data;
    if (mode === 5) {
      self.postMessage({ result: evidence(text, query) });
      return;
    }
    if (mode === 4) {
      self.postMessage({ result: brief(text) });
      return;
    }
    const a = analyze(text, mode === 1 ? query : '');
    self.postMessage({
      result: mode === 2 ? a.topics.join(' · ') : mode === 3 ? a.actions : a.results,
    });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Cannot analyze text.' });
  }
};
