import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import Appearance from './Appearance';
export default function Settings() {
  const [storage, setStorage] = useState<{ usage: number; quota: number }>();
  useEffect(() => {
    if (!navigator.storage?.estimate) return;
    void navigator.storage
      .estimate()
      .then(({ usage, quota }) => {
        if (usage !== undefined && quota !== undefined) setStorage({ usage, quota });
      })
      .catch(() => {
        /* Browser storage estimates may be unavailable. */
      });
  }, []);
  const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  const ratio = storage?.quota ? storage.usage / storage.quota : 0;
  return (
    <div className="content settings-page">
      <div className="welcome-eyebrow">
        <span className="eyebrow-line" /> MAKE IT YOURS
      </div>
      <h1>Settings</h1>
      <p className="settings-intro">
        A workspace that feels like yours. These preferences stay on this device.
      </p>
      <section className="settings-card">
        <div>
          <h2>Appearance</h2>
          <p>Choose the look that works for you.</p>
        </div>
        <Appearance />
      </section>
      <section className="settings-card storage-card">
        <div>
          <h2>Your data, your device</h2>
          <p>
            OpenDesk stores your files and preferences in this browser. Download copies of important
            files to keep a backup.
          </p>
          {storage ? (
            <div className="storage-meter">
              <p>
                {megabytes(storage.usage)} used of approximately {megabytes(storage.quota)}{' '}
                available
              </p>
              <progress
                aria-label="Browser storage used"
                value={storage.usage}
                max={storage.quota || 1}
              />
              {ratio > 0.8 && (
                <p className="storage-warning" role="alert">
                  Storage is over 80% full. Download backups and free space on this device.
                </p>
              )}
            </div>
          ) : (
            <p>Storage estimate is unavailable in this browser.</p>
          )}
        </div>
        <ShieldCheck size={29} />
      </section>
    </div>
  );
}
