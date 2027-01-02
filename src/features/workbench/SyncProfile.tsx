import { useWords } from '../../lib/locale';
export default function SyncProfile({
  profile,
  set,
  disabled,
}: {
  profile?: File;
  set: (file?: File) => void;
  disabled: boolean;
}) {
  const t = useWords();
  return (
    <div>
      <label>
        {t('Check before sync')}
        <input
          type="file"
          accept=".json"
          disabled={disabled}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) set(file);
            e.target.value = '';
          }}
        />
      </label>
      {profile && (
        <p role="status">
          {profile.name}{' '}
          <button type="button" disabled={disabled} onClick={() => set()}>
            {t('Remove checks')}
          </button>
        </p>
      )}
      <p>
        Optional for this session. Load saved column checks with a key and unique headings to block
        flagged updates in either direction. Stop two-way sync to change checks.
      </p>
    </div>
  );
}
