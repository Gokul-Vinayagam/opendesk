import {
  ClipboardPaste,
  Copy,
  Scissors,
  Paintbrush,
  Sigma,
  TableProperties,
  Search,
  ListFilter,
  Columns3,
} from 'lucide-react';
import { useStudio } from './studio';
import { Tool } from './Button';
import Formatting from './Formatting';
import { addresses } from '../model';
export default function Home() {
  const { e, s, r, paint, pick, clipboard, copy, quick, open } = useStudio(),
    a = useStudio().c.style ?? {};
  function clip(cut = false) {
    e.act(() => {
      addresses(r);
      const text = e.copy();
      copy(text);
      void navigator.clipboard?.writeText(text).catch(() => {});
      if (cut) e.clear();
    });
  }
  return (
    <>
      <div className="sh-group">
        <Tool
          name="Paste"
          icon={ClipboardPaste}
          disabled={s.protected}
          action={() =>
            e.run(async () => {
              let text = clipboard;
              try {
                text = (await navigator.clipboard.readText()) || text;
              } catch {
                if (!text)
                  throw Error('Use Ctrl+V or paste in the formula bar to access the clipboard.');
              }
              if (text) e.paste(text);
            })
          }
        />
        <div className="sh-stack">
          <Tool
            compact
            name="Cut"
            icon={Scissors}
            disabled={s.protected}
            action={() => clip(true)}
          />
          <Tool compact name="Copy" icon={Copy} action={() => clip()} />
        </div>
        <Tool
          name="Format painter"
          icon={Paintbrush}
          disabled={s.protected}
          pressed={!!paint}
          action={() => pick(paint ? undefined : a)}
        />
      </div>
      <Formatting /> <Tool name="Conditional formatting" icon={TableProperties} />
      <Tool name="Format conversion" icon={Columns3} />
      <Tool
        name="AutoSum"
        icon={Sigma}
        disabled={s.protected || e.calculating}
        action={() => quick('SUM')}
        help="Sum selection in the first cell below"
      />
      <Tool name="Fill" icon={ListFilter} />
      <Tool name="Find" icon={Search} action={() => open('Find & replace')} />
    </>
  );
}
