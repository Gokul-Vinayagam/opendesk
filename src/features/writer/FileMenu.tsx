import { Link, useNavigate } from 'react-router-dom';
import {
  Menu,
  FolderOpen,
  Files,
  HardDrive,
  Undo2,
  Redo2,
  Save,
  LayoutTemplate,
  Printer,
} from 'lucide-react';
import WriterMenu from './WriterMenu';
import { useTools } from './desk/context';
export default function FileMenu() {
  const navigate = useNavigate();
  const { e: editor, actions, state } = useTools();
  const save = () => void state.flush().catch(() => {});
  return (
    <WriterMenu
      title="File"
      kind="w-file"
      icon={
        <>
          <Menu size={16} />
          <span>File</span>
        </>
      }
    >
      <Link to="/writer/">
        <FolderOpen size={17} />
        New / Open
      </Link>
      <Link to="/">
        <HardDrive size={17} />
        All files
      </Link>
      <button
        className="w-file-history"
        disabled={!editor.can().undo()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 size={17} />
        Undo
      </button>
      <button
        className="w-file-history"
        disabled={!editor.can().redo()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 size={17} />
        Redo
      </button>
      <button onClick={save}>
        <Save size={17} />
        Save
      </button>
      <button
        disabled={!!actions.busy}
        onClick={() =>
          void actions.copy().then((id) => {
            if (id) navigate('/writer/?id=' + id);
          })
        }
      >
        <Files size={17} />
        Save copy
      </button>
      <button disabled={!!actions.busy} onClick={() => void actions.template()}>
        <LayoutTemplate size={17} />
        Save template
      </button>
      <button disabled={!!actions.busy} onClick={() => void actions.run('print')}>
        <Printer size={17} />
        Print preview
      </button>
    </WriterMenu>
  );
}
