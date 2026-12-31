import { useEffect, useRef, useState, useMemo } from 'react';
import { useSearchParams, useLocation } from 'react-router-dom';
import { groups, scan, category, type Group, type Hit } from './library';
import { listCards, type FileInfo } from '../../lib/storage';
import { extract } from '../workbench/source';
import { archive, summarize, type Summary } from './build';
import type { Command } from './Groups';
import type { Passage } from './Review';

type Popup =
  | { kind: 'revise'; files: FileInfo[] }
  | { kind: 'draft'; rows: Summary[] }
  | { kind: 'reader'; rows: Passage[] }
  | { kind: 'zip'; blob: Blob }
  | { kind: 'group'; action: Command };
type Search = {
  files: FileInfo[];
  term: string;
  checked: number;
  missed: number;
  hits: Map<string, Hit>;
};
export function useLibrary() {
  const [params, change] = useSearchParams();
  const [files, setFiles] = useState<FileInfo[]>([]),
    [list, set] = useState<Group[]>([]);
  const { state } = useLocation() as { state: { phrase?: unknown } | null };
  const [query, search] = useState(typeof state?.phrase === 'string' ? state.phrase : ''),
    [inside, include] = useState(true),
    [kind, filter] = useState('All types'),
    [stars, star] = useState(false);
  const [order, sort] = useState('Recent'),
    [selected, select] = useState<string[]>([]);
  const [scanResult, update] = useState<Search>();
  const [message, say] = useState(''),
    [error, report] = useState(''),
    [popup, show] = useState<Popup>();
  const controller = useRef<AbortController>(),
    lifetime = useRef(0);
  const group = list.find((g) => g.id === params.get('group'));
  async function refresh() {
    const request = ++lifetime.current;
    try {
      const [items, collections] = await Promise.all([listCards(), groups()]);
      if (request !== lifetime.current) return;
      setFiles(items);
      set(collections);
      const live = new Set(items.map((f) => f.id));
      select((prev) => prev.filter((id) => live.has(id)));
      report('');
    } catch {
      if (request !== lifetime.current) return;
      report('Cannot load this workspace. Check local browser storage.');
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    const onFocus = () => {
      if (!controller.current) void refresh();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimeout(timer);
      controller.current?.abort();
      window.removeEventListener('focus', onFocus);
    };
  }, []);
  function switchGroup(id: string) {
    change(id ? { group: id } : {});
    select([]);
    search('');
    filter('All types');
    star(false);
    report('');
  }
  const candidates = useMemo(() => {
    const ids = group && new Set(group.ids);
    return files.filter(
      (f) =>
        (!ids || ids.has(f.id)) &&
        (!stars || f.starred) &&
        (kind === 'All types' || category(f) === kind),
    );
  }, [files, group, stars, kind]);
  const cache = useMemo(
    () => ({ files: candidates, texts: new Map<FileInfo, string>(), size: 0 }),
    [candidates],
  );
  const term = query.trim().toLowerCase();
  const body = inside && term.length >= 2;
  useEffect(() => {
    if (!body) return;
    const task = new AbortController();
    const timer = window.setTimeout(
      () =>
        void scan(
          cache.files,
          term,
          task.signal,
          (checked, missed, hits) => update({ term, files: cache.files, checked, missed, hits }),
          cache,
        ).catch(() => {
          if (!task.signal.aborted) report('Search stopped. Try a narrower filter.');
        }),
      250,
    );
    return () => {
      clearTimeout(timer);
      task.abort();
    };
  }, [cache, term, body]);
  const result =
    body && scanResult?.files === candidates && scanResult.term === term ? scanResult : undefined;
  const matches = candidates.filter(
    (f) => !term || f.name.toLowerCase().includes(term) || result?.hits.has(f.id),
  );
  if (order === 'Name')
    matches.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (order === 'Largest') matches.sort((a, b) => b.size - a.size);
  const lookup = new Map(files.map((f) => [f.id, f]));
  const chosen = selected.flatMap((id) => lookup.get(id) ?? []);
  function toggle(id: string) {
    select((prev) => (prev.includes(id) ? prev.filter((k) => k !== id) : [...prev, id]));
  }
  async function run(task: 'zip' | 'draft' | 'reader', sources = chosen) {
    if (controller.current || !sources.length) return;
    const c = new AbortController();
    controller.current = c;
    report('');
    try {
      if (task === 'zip') {
        say('Packing selected files…');
        const blob = await archive(sources, c.signal);
        c.signal.throwIfAborted();
        show({ kind: 'zip', blob });
      } else {
        if (sources.length > 50) throw Error('Select up to 50 files to create a draft.');
        const rows: Summary[] = [],
          texts: Passage[] = [];
        for (const [i, file] of sources.entries()) {
          say('Reading ' + (i + 1) + ' of ' + sources.length + ' · ' + file.name);
          if (task === 'draft') rows.push(await summarize(file, c.signal));
          else texts.push({ file, text: await extract(file.id, c.signal) });
          c.signal.throwIfAborted();
        }
        show(task === 'draft' ? { kind: 'draft', rows } : { kind: 'reader', rows: texts });
      }
    } catch (e) {
      if (!c.signal.aborted)
        report(e instanceof Error ? e.message : 'Could not read the selection.');
    } finally {
      say('');
      controller.current = undefined;
    }
  }
  return {
    files,
    list,
    group,
    query,
    search,
    inside,
    include,
    kind,
    filter,
    stars,
    star,
    order,
    sort,
    selected,
    select,
    toggle,
    chosen,
    matches,
    result,
    body,
    term,
    total: candidates.length,
    refresh,
    run,
    message,
    error,
    popup,
    show,
    switchGroup,
    cancel: () => controller.current?.abort(),
    edit: (action: Command) => show({ kind: 'group', action }),
    finish: (next: Group[], id: string) => {
      lifetime.current++;
      set(next);
      switchGroup(id);
      show(undefined);
    },
  };
}
