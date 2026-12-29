import { useWords } from '../../lib/locale';
import { useState } from 'react';
import { fillFrame, emptyCrop, sides, validCrop } from './crop';
import type { Item } from './model';
export default function CropPanel({
  object,
  update,
}: {
  object: Item;
  update: (p: Partial<Item>) => void;
}) {
  const t = useWords(),
    c = object.crop ?? emptyCrop;
  const [image, read] = useState<{ src: string; ratio: number }>();
  const crop =
    image?.src === object.src ? fillFrame(image.ratio, object.width / object.height) : undefined;
  return (
    <details>
      <summary>{t('Crop picture')}</summary>
      <p>
        Trim each edge by percentage. The frame stays in place. Keep at least 1% on both axes. The
        original pixels remain in the file.
      </p>
      <img
        hidden
        alt=""
        src={object.src}
        onLoad={(e) =>
          read({
            src: object.src,
            ratio: e.currentTarget.naturalWidth / e.currentTarget.naturalHeight,
          })
        }
      />
      <button
        disabled={!crop}
        onClick={() => update({ crop: crop && sides.some((k) => crop[k]) ? crop : undefined })}
      >
        {t('Fill frame proportionally')}
      </button>
      {sides.map((k) => {
        const other = ({ l: 'r', r: 'l', t: 'b', b: 't' } as const)[k];
        return (
          <label key={k}>
            {{ l: 'Left', r: 'Right', t: 'Top', b: 'Bottom' }[k]} (%)
            <input
              type="number"
              min={0}
              max={(99000 - c[other]) / 1000}
              step={0.1}
              value={c[k] / 1000}
              onChange={(e) => {
                const next = { ...c, [k]: Math.round(Number(e.target.value) * 1000) };
                if (validCrop(next)) update({ crop: next });
              }}
            />
          </label>
        );
      })}
      <button disabled={!object.crop} onClick={() => update({ crop: undefined })}>
        {t('Reset crop')}
      </button>
    </details>
  );
}
