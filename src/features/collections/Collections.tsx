import { lazy, Suspense } from 'react';
import { useWords } from '../../lib/locale';
import { Link } from 'react-router-dom';
import {
  FolderPlus,
  Search,
  Star,
  RefreshCw,
  Archive,
  ArrowLeftRight,
  Layers,
  ArrowLeft,
} from 'lucide-react';
import { useLibrary } from './useLibrary';
import { readable } from '../workbench/source';
import Results from './Results';
import { fileSize } from '../../lib/fileFormat';
import { GroupDialog } from './Groups';
import { Draft, Reader, Package } from './Review';
import './collections.css';

const BulkEdit = lazy(() => import('./revisions/BulkEdit'));
export default function Collections() {
  const t = useWords();
  const s = useLibrary();
  const { group, popup, chosen, matches } = s;
  const close = () => s.show(undefined);
  const visible = new Set(matches.map((f) => f.id));
  const hidden = chosen.filter((f) => !visible.has(f.id)).length;
  const scanning = s.body && (s.result?.checked ?? 0) < s.total;
  const count = chosen.length;
  return (
    <section className="suite-page collections">
      <header>
        <div>
          <Link to="/" className="back-files">
            <ArrowLeft size={16} />
            All files
          </Link>
          <h1>Collections</h1>
        </div>
        <button className="primary-button" onClick={() => s.edit('New collection')}>
          <FolderPlus size={18} />
          New collection
        </button>
      </header>
      <p>
        Group files for a project, compare text or create an editable draft from several sources.
      </p>
      <div className="collection-picker">
        <select
          aria-label="Active collection"
          value={group?.id ?? ''}
          onChange={(e) => s.switchGroup(e.target.value)}
        >
          <option value="">All local files ({s.files.length})</option>
          {s.list.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        {group && (
          <>
            <button onClick={() => s.edit('Rename collection')}>Rename</button>
            <button onClick={() => s.edit('Delete collection')}>Delete collection</button>
          </>
        )}
        <button title="Refresh files" aria-label="Refresh files" onClick={() => void s.refresh()}>
          <RefreshCw size={17} />
        </button>
      </div>
      <div className="collection-filters">
        <label className="collection-query">
          <Search size={18} />
          <input
            aria-label="Search collection"
            type="search"
            placeholder="Find a filename or phrase"
            maxLength={160}
            value={s.query}
            onChange={(e) => s.search(e.target.value)}
          />
        </label>
        <select aria-label="File type" value={s.kind} onChange={(e) => s.filter(e.target.value)}>
          {[
            'All types',
            'Documents',
            'Spreadsheets',
            'Presentations',
            'PDFs',
            'OCR',
            'Images',
            'Other',
          ].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select aria-label="Order results" value={s.order} onChange={(e) => s.sort(e.target.value)}>
          {['Recent', 'Largest', 'Name'].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button aria-pressed={s.stars} onClick={() => s.star(!s.stars)}>
          <Star size={16} />
          Starred only
        </button>
      </div>
      <div className="collection-meta">
        <label>
          <input type="checkbox" checked={s.inside} onChange={(e) => s.include(e.target.checked)} />
          Search inside files
        </label>
        <span role="status">
          {scanning
            ? 'Checking ' + (s.result?.checked ?? 0) + ' / ' + s.total
            : matches.length + ' results'}
          {s.result?.missed ? ' · ' + s.result.missed + ' searched by name only' : ''}
        </span>
      </div>
      {s.inside && s.term && (
        <small>
          Content search uses 2+ characters. Files over 30 MB or 200,000 characters, locked files
          and unsupported formats match by name only.
        </small>
      )}
      {s.error && <p role="alert">{s.error}</p>}
      <Results state={s} scanning={scanning} />
      {s.message ? (
        <div className="selection-bar" role="status">
          <strong>{s.message}</strong>
          <button onClick={s.cancel}>Cancel</button>
        </div>
      ) : (
        count > 0 && (
          <div className="selection-bar">
            <span>
              <strong>
                {count} selected{hidden > 0 ? ' · ' + hidden + ' hidden' : ''}
              </strong>
              <small>{fileSize(chosen.reduce((a, b) => a + b.size, 0))}</small>
            </span>
            <button className="primary-button" onClick={() => void s.run('draft')}>
              <Layers size={17} />
              Create draft
            </button>
            <button onClick={() => s.edit(s.list.length ? 'Add to collection' : 'New collection')}>
              {s.list.length ? 'Add to collection' : 'Save selection'}
            </button>
            {group && (
              <button onClick={() => s.edit('Remove from collection')}>
                Remove from collection
              </button>
            )}
            {count === 2 && chosen.every(readable) && (
              <button onClick={() => void s.run('reader')}>
                <ArrowLeftRight size={17} />
                Compare text
              </button>
            )}
            <button onClick={() => s.show({ kind: 'revise', files: chosen })}>
              {t('Replace across files')}
            </button>
            <button onClick={() => void s.run('zip')}>
              <Archive size={17} />
              ZIP
            </button>
            <button onClick={() => s.select([])}>Clear selection</button>
          </div>
        )
      )}
      {popup?.kind === 'group' && (
        <GroupDialog
          action={popup.action}
          list={s.list}
          current={group}
          finish={s.finish}
          close={close}
          ids={s.selected}
        />
      )}
      {popup?.kind === 'reader' && <Reader initial={popup.rows} close={close} />}
      {popup?.kind === 'draft' && (
        <Draft initial={popup.rows} name={group?.name ?? 'Project review'} close={close} />
      )}
      {popup?.kind === 'revise' && (
        <Suspense fallback={<p role="status">Loading…</p>}>
          <BulkEdit
            files={popup.files}
            query={s.query}
            close={close}
            saved={(ids) => {
              s.select(ids);
              void s.refresh();
            }}
          />
        </Suspense>
      )}
      {popup?.kind === 'zip' && <Package blob={popup.blob} close={close} />}
    </section>
  );
}
