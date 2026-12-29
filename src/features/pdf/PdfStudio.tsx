import Opening from './Opening';
import { useStudio } from './useStudio';
import { useProtection } from './useProtection';
import StudioTools from './StudioTools';
import { useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { undoOverwrite, type StoredFile } from '../../lib/storage';
import type { SplitMode } from './operations';
import { usePdfPages } from './usePdfPages';
import { usePdfDocument } from './usePdfDocument';
import { usePdfSearch } from './usePdfSearch';
import { usePdfProcessing } from './usePdfProcessing';
import PdfControls from './PdfControls';
import PdfLayout from './PdfLayout';
import PdfSaveBar from './PdfSaveBar';
import PasswordDialog from './PasswordDialog';
import UnsavedDialog from './UnsavedDialog';
import MergeQueue from './MergeQueue';
import SplitPanel from './SplitPanel';
export default function PdfStudio({ initialFile }: { initialFile: StoredFile }) {
  const navigate = useNavigate();
  const [file, setFile] = useState<StoredFile>(initialFile);
  const [zoom, setZoom] = useState(1);
  const [pageDirty, setDirty] = useState(false);

  const [mergeFiles, setMergeFiles] = useState<File[]>([]);
  const [splitOpen, setSplitOpen] = useState(false);
  const allowNavigation = useRef(false);
  const {
    pdf,
    source,
    error: openError,
    passwordRequest,
    submit,
    cancel: cancelPassword,
    encrypted,
    password,
  } = usePdfDocument(file, () => navigate('/'));
  const {
    query,
    setQuery,
    matches,
    searching,
    progress,
    error: searchError,
    cancel: cancelSearch,
  } = usePdfSearch(pdf);
  const {
    pages,
    selected,
    checked,
    view,
    setSelected,
    selectPage,
    toggleCheck,
    move,
    rotate,
    remove,
  } = usePdfPages(pdf, () => setDirty(true));
  const nav = { view, pages, selected, selectPage, checked };
  const studio = useStudio(file, pdf, encrypted.current, password.current, pageDirty, nav);
  const dirty = pageDirty || studio.pending;
  const { blocker, undoAvailable, setUndoAvailable } = useProtection(
    initialFile.id,
    dirty,
    allowNavigation,
  );
  const {
    process,
    busy,
    error,
    undoFailed,
    rejectEncrypted,
    cancel: cancelOperation,
  } = usePdfProcessing({
    file,
    pages,
    encrypted: encrypted.current,
    studio,
    onFile: (updated) => {
      studio.reset();
      setFile(updated);
    },
    onSaved: () => setDirty(false),
    onCopyNavigation: () => {
      allowNavigation.current = true;
    },
  });
  const merge = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length) setMergeFiles(files);
    event.target.value = '';
  };
  const confirmMerge = async () => {
    if (await process('merge', mergeFiles)) {
      setDirty(true);
      setMergeFiles([]);
    }
  };
  const save = async () => {
    const succeeded = await process('save');
    if (succeeded) setUndoAvailable(true);
    return succeeded;
  };
  const undo = async () => {
    const previous = await undoOverwrite(file.id, file);
    if (previous) {
      studio.reset();
      setFile(previous);
      setUndoAvailable(false);
      setDirty(false);
    }
  };
  const split = (mode: SplitMode) => {
    void process('split', mode);
    setSplitOpen(false);
  };
  const leaveWithSave = () => {
    void save().then((succeeded) => {
      if (succeeded && blocker.state === 'blocked') blocker.proceed();
    });
  };
  if (passwordRequest)
    return (
      <PasswordDialog
        key={passwordRequest.attempt}
        incorrect={passwordRequest.incorrect}
        onSubmit={submit}
        onCancel={cancelPassword}
      />
    );
  if (!pdf || source !== file.blob) return <Opening openError={openError} />;
  return (
    <div className="pdf-studio" data-tab={studio.reader.tab} data-present={studio.reader.present}>
      <PdfControls
        name={file.name}
        count={pages.length}
        selected={selected}
        busy={busy}
        disabled={!!studio.progress || studio.sanitizing}
        error={error || searchError}
        query={query}
        searching={searching}
        progress={progress}
        total={pdf.numPages}
        matches={matches.length}
        onBack={() => navigate('/')}
        onSave={() => {
          void process('copy');
        }}
        onMove={(direction) => (encrypted.current ? rejectEncrypted() : move(direction))}
        onRotate={() =>
          encrypted.current
            ? rejectEncrypted()
            : studio.marks.length
              ? studio.report('Save the marks before rotating pages.')
              : rotate()
        }
        onDelete={() =>
          encrypted.current
            ? rejectEncrypted()
            : studio.pending
              ? studio.report('Save edits before deleting pages.')
              : remove()
        }
        onMerge={merge}
        onSplit={() => setSplitOpen((open) => !open)}
        onDownload={() => {
          void process('download');
        }}
        onQuery={setQuery}
        onCancelSearch={cancelSearch}
        onFirstResult={() => {
          const index = pages.findIndex((page) => page.index === matches[0]);
          if (index >= 0) selectPage(index);
        }}
        onCancelOperation={cancelOperation}
      />
      <StudioTools
        studio={studio}
        page={pages[selected]?.index ?? 0}
        size={file.size}
        busy={busy}
      />
      <PdfSaveBar
        dirty={dirty}
        undoAvailable={undoAvailable}
        busy={busy || !!studio.progress || studio.sanitizing}
        onSave={() => {
          void save();
        }}
        onUndo={() => {
          void undo().catch(undoFailed);
        }}
      />
      {splitOpen && (
        <SplitPanel
          selected={selected}
          selectedPages={pages
            .map((page, index) => (checked.has(page.index) ? index : -1))
            .filter((index) => index >= 0)}
          pageCount={pages.length}
          onSplit={split}
          onCancel={() => setSplitOpen(false)}
        />
      )}
      <PdfLayout
        studio={studio}
        busy={busy || !!studio.progress}
        pdf={pdf}
        pages={pages}
        selected={selected}
        zoom={zoom}
        onZoom={setZoom}
        matches={matches}
        checkedPages={checked}
        onToggleCheck={toggleCheck}
        view={view}
        onSelect={selectPage}
        onClickPage={setSelected}
      />
      {mergeFiles.length > 0 && (
        <MergeQueue
          files={mergeFiles}
          busy={busy}
          error={error}
          onChange={setMergeFiles}
          onConfirm={() => {
            void confirmMerge();
          }}
          onCancel={() => setMergeFiles([])}
        />
      )}
      {blocker.state === 'blocked' && (
        <UnsavedDialog
          busy={busy || !!studio.progress}
          onSave={studio.sanitizing ? undefined : leaveWithSave}
          onDiscard={() => {
            studio.reset();
            setDirty(false);
            blocker.proceed();
          }}
          onCancel={() => blocker.reset()}
        />
      )}
    </div>
  );
}
