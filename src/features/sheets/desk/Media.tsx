import { lazy, useState } from 'react';
import { useStudio } from './studio';
import { Speech } from '../../writer/desk/Reading';
import { Art } from '../../writer/desk/Graphics';
import { DrawPad } from '../../writer/desk/Drawing';
import { Composition } from '../../writer/desk/Assist';
import { addresses } from '../model';
import { literal } from './data';
const MathImage = lazy(() =>
  import('../../writer/desk/Equation').then((m) => ({ default: m.MathImage })),
);
export function Media() {
  const { panel, c, e, cell, v, r, put } = useStudio();
  const [message, say] = useState('');
  const picture = (src: string) => {
    if (src.length > 5000000 || !/^data:image\/(png|jpeg|webp);base64,/.test(src)) {
      say('Choose a PNG, JPEG or WebP under 3 MB.');
      return;
    }
    cell({ picture: src });
    say('Image stored in the native workbook. Double-click the cell for a larger view.');
  };
  const work = async (fn: () => Promise<void>) => e.run(fn);
  if (panel === 'Local assistant')
    return (
      <Composition
        initial="Suggest an Excel formula for "
        work={work}
        insert={(v) => put(literal(v))}
      />
    );
  if (panel === 'Read aloud') {
    let text: string;
    try {
      text = addresses(r, 2000)
        .map((k) => v[k])
        .filter((x) => x !== undefined && x !== '')
        .join(', ');
    } catch {
      return <p>Select up to 2,000 cells.</p>;
    }
    return (
      <>
        <Speech text={text} work={work} say={say} />
        <p>{message}</p>
      </>
    );
  }
  return (
    <>
      <p>
        Pictures appear inside the selected cell. The existing value is kept. Save an OpenDesk copy
        to retain pictures.
      </p>
      {panel === 'Draw' ? (
        <DrawPad panel={panel} insert={picture} report={say} work={work} />
      ) : panel === 'Equation' ? (
        <MathImage insert={picture} work={work} />
      ) : panel === 'Screenshot' ? (
        typeof navigator.mediaDevices?.getDisplayMedia === 'function' ? (
          <button
            onClick={() =>
              e.run(async () =>
                picture((await (await import('../../writer/desk/capture')).capture()).toDataURL()),
              )
            }
          >
            Choose screen
          </button>
        ) : (
          <p>Screen capture is unavailable. Use Pictures with a saved screenshot.</p>
        )
      ) : panel === 'Camera' || panel === 'Pictures' ? (
        <>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            capture={panel === 'Camera' ? 'environment' : undefined}
            onChange={(ev) => {
              const file = ev.target.files?.[0];
              if (!file) return;
              e.run(async () => {
                if (file.size > 15000000) throw Error('Choose an image under 15 MB.');
                const img = new Image();
                img.src = URL.createObjectURL(file);
                try {
                  await img.decode();
                  const canvas = document.createElement('canvas'),
                    ratio = Math.min(1, 1200 / Math.max(img.width, img.height));
                  canvas.width = Math.max(1, img.width * ratio);
                  canvas.height = Math.max(1, img.height * ratio);
                  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
                  picture(canvas.toDataURL('image/webp', 0.88));
                } finally {
                  URL.revokeObjectURL(img.src);
                }
              });
            }}
          />
          {c.picture && (
            <>
              <img alt="Cell preview" src={c.picture} />
              <button onClick={() => cell({ picture: undefined })}>Remove picture</button>
            </>
          )}
        </>
      ) : (
        <Art panel={panel} initial="" insert={picture} />
      )}
      <p role="status">{message}</p>
    </>
  );
}
