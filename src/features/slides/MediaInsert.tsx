import { Film } from 'lucide-react';
import { item, type Item } from './model';
import { readMedia } from './media';
export default function MediaInsert({
  disabled,
  insert,
  task,
}: {
  disabled: boolean;
  insert: (o: Item) => void;
  task: (fn: (signal: AbortSignal) => Promise<void>) => Promise<void>;
}) {
  return (
    <label title="Add audio or video" className="deck-file">
      <Film size={17} />
      <span>Media</span>
      <input
        aria-label="Add audio or video"
        type="file"
        accept=".wav,.mp3,.ogg,.mp4,.webm"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file)
            void task(async (signal) => {
              const media = await readMedia(file, signal);
              insert({
                ...item(media.kind),
                ...media,
                text: file.name,
              });
            });
        }}
      />
    </label>
  );
}
