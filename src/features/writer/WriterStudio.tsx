import { lazy } from 'react';
import { editors } from '../../app/intent';
import { useSearchParams } from 'react-router-dom';
import WriterLanding from './WriterLanding';

import './writer.css';
import './workspace.css';
import './ribbon.css';
import './compact.css';
import './desk/desk.css';
const WriterEditor = lazy(editors.writer);
export default function WriterStudio() {
  const [query] = useSearchParams();
  const id = query.get('id');
  return id ? <WriterEditor key={id} id={id} /> : <WriterLanding source={query.get('source')} />;
}
