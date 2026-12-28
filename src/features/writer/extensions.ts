import { annotation, formatting } from './desk/markup';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { TableKit } from '@tiptap/extension-table';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import {
  CellColor,
  WriterImage,
  Indent,
  PageBreak,
  SectionBreak,
  Note,
  TextBox,
  Shape,
  Contents,
} from './nodes';
export const writerExtensions = [
  ...annotation,
  formatting,
  StarterKit.configure({
    link: { openOnClick: false, autolink: false, HTMLAttributes: { rel: 'noopener noreferrer' } },
  }),
  TextStyleKit,
  TextAlign.configure({ types: ['paragraph', 'heading'] }),
  Highlight.configure({ multicolor: true }),
  TableKit.configure({ table: { resizable: true } }),
  Subscript,
  Superscript,

  CellColor,
  WriterImage,
  Indent,
  PageBreak,
  SectionBreak,
  Note,
  TextBox,
  Shape,
  Contents,
];
