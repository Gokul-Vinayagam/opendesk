import { Extension, Node, mergeAttributes } from '@tiptap/core';
import Image from '@tiptap/extension-image';
export const WriterImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: 'left',
        parseHTML: (el) => el.getAttribute('data-align'),
        renderHTML: (attrs) => ({
          'data-align': attrs.align,
          style: `display:block;margin-left:${attrs.align === 'left' ? '0' : 'auto'};margin-right:${attrs.align === 'right' ? '0' : 'auto'}`,
        }),
      },
    };
  },
}).configure({
  allowBase64: true,
  resize: { enabled: true, alwaysPreserveAspectRatio: true, minWidth: 40, minHeight: 24 },
  HTMLAttributes: { class: 'writer-image' },
});
export const Indent = Extension.create({
  name: 'indent',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          lineHeight: {
            default: '1.5',
            parseHTML: (el) => el.style.lineHeight || '1.5',
            renderHTML: (a) => ({ style: `line-height:${a.lineHeight}` }),
          },
          indent: {
            default: 0,
            parseHTML: (el) =>
              Math.min(8, Math.max(0, Math.round(parseFloat(el.style.marginLeft || '0') / 24))),
            renderHTML: (a) => ({ style: `margin-left:${Number(a.indent) * 24}px` }),
          },
        },
      },
    ];
  },
});
export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  parseHTML() {
    return [{ tag: 'div[data-page-break]' }];
  },
  renderHTML() {
    return ['div', { 'data-page-break': 'true', class: 'writer-break' }, 'Page break'];
  },
});
export const SectionBreak = Node.create({
  name: 'sectionBreak',
  group: 'block',
  atom: true,
  parseHTML() {
    return [{ tag: 'div[data-section-break]' }];
  },
  renderHTML() {
    return ['div', { 'data-section-break': 'true', class: 'writer-break' }, 'Section break'];
  },
});
export const Note = Node.create({
  name: 'note',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() {
    return {
      end: { default: false, parseHTML: (el) => el.hasAttribute('data-endnote') },
      text: { default: '', parseHTML: (el) => el.getAttribute('data-note') },
      number: { default: 1, parseHTML: (el) => Number(el.textContent) || 1 },
    };
  },
  parseHTML() {
    return [{ tag: 'sup[data-note]' }];
  },
  renderHTML({ node }) {
    return [
      'sup',
      {
        'data-endnote': node.attrs.end ? 'true' : null,
        'data-note': node.attrs.text,
        class: 'writer-note',
        title: node.attrs.text,
      },
      String(node.attrs.number),
    ];
  },
});
export const TextBox = Node.create({
  name: 'textBox',
  group: 'block',
  content: 'paragraph+',
  defining: true,
  parseHTML() {
    return [{ tag: 'aside[data-text-box]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      'aside',
      mergeAttributes(HTMLAttributes, { 'data-text-box': 'true', class: 'writer-text-box' }),
      0,
    ];
  },
});
export const Shape = Node.create({
  name: 'shape',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      kind: { default: 'rectangle' },
      color: { default: '#315da8' },
      width: { default: 160 },
      height: { default: 80 },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'div[data-shape]',
        getAttrs: (el) => ({
          kind: el.getAttribute('data-shape'),
          color: el.style.backgroundColor,
          width: parseFloat(el.style.width) || 160,
          height: parseFloat(el.style.height) || 80,
        }),
      },
    ];
  },
  renderHTML({ node }) {
    return [
      'div',
      {
        'data-shape': node.attrs.kind,
        role: 'img',
        'aria-label': node.attrs.kind,
        style: `width:${Math.min(600, Number(node.attrs.width))}px;height:${Math.min(600, Number(node.attrs.height))}px;background-color:${node.attrs.color};border-radius:${node.attrs.kind === 'ellipse' ? '50%' : '0'}`,
      },
    ];
  },
});
export const Contents = Node.create({
  name: 'contents',
  group: 'block',
  atom: true,
  addAttributes() {
    return { entries: { default: [] }, kind: { default: 'Contents' }, depth: { default: 3 } };
  },
  parseHTML() {
    return [
      {
        tag: 'nav[data-contents]',
        getAttrs: (el) => ({
          entries: Array.from(el.querySelectorAll('li')).map((li) => li.textContent ?? ''),
        }),
      },
    ];
  },
  renderHTML({ node }) {
    const entries = node.attrs.entries as string[];
    return [
      'nav',
      { 'data-contents': 'true', class: 'writer-toc' },
      ['strong', {}, String(node.attrs.kind)],
      ['ol', {}, ...entries.map((text) => ['li', {}, text])],
    ];
  },
});

export const CellColor = Extension.create({
  name: 'cellColor',
  addGlobalAttributes() {
    return [
      {
        types: ['tableCell', 'tableHeader'],
        attributes: {
          backgroundColor: {
            default: null,
            parseHTML: (el) => el.style.backgroundColor || null,
            renderHTML: (a) =>
              a.backgroundColor ? { style: `background-color:${a.backgroundColor}` } : {},
          },
        },
      },
    ];
  },
});
