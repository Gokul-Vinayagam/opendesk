import type { Editor } from '@tiptap/core';
import { notes } from './inspect';
export function exportHtml(editor: Editor) {
  const container = document.createElement('div');
  container.innerHTML = editor.getHTML();
  container.querySelectorAll('[data-writer-tag]').forEach((el) => el.replaceWith(...el.childNodes));
  const items = notes(editor);
  if (items.length) {
    const section = document.createElement('aside');
    section.className = 'writer-endnotes';
    const title = document.createElement('h2');
    title.textContent = 'Notes';
    section.append(title);
    for (const note of items) {
      const p = document.createElement('p');
      p.textContent = note.number + '. ' + note.text;
      section.append(p);
    }
    container.append(section);
  }
  return container.innerHTML;
}
