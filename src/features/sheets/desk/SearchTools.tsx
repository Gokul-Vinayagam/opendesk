import { useState } from 'react';
import { useStudio } from './studio';
export function SearchTools() {
  const { tab, open } = useStudio();
  const [search, set] = useState('');
  const names = [
    'Home',
    'Data',
    'Insert',
    'Page Layout',
    'Formulas',
    'Review',
    'View',
    'Tools',
    'Premium',
    'Charts',
    'Layout',
    'File',
  ];
  return (
    <>
      <label>
        Search tools
        <input value={search} onChange={(v) => set(v.target.value)} />
      </label>
      {[
        ...new Set([
          ...names,
          'Insert function',
          'Formula help',
          'Conditional formatting',
          'Invoice maker',
          'Page setup',
          'Export PDF',
          'Compress file',
          'Merge sheets',
          'Split sheets',
          'Form',
          'Find & replace',
          'Read aloud',
          'Pictures',
          'Screen recorder',
          'Spelling',
          'Zoom',
          'Data analysis',
          'Name manager',
          'Protection',
          'What-if analysis',
          'Edit ranges',
          'Comments',
          'Link',
          'Attachments',
          'Text to columns',
          'Duplicates',
          'Share workbook',
          'Export picture',
          'Smart toolbox',
          'Python editor',
          'VB editor',
          'Macros',
          'Goal seek',
          'Quick formula',
          'Trace precedents',
          'Trace dependents',
          'Calculation',
          'Page breaks',
          'Group rows',
          'Edit links',
          'Screenshot',
          'Task pane',
          'Diagram',
          'Get data',
          'Background',
          'Custom views',
          'Themes',
          'Header & footer',
          'Screen grab & OCR',
          'Text box',
          'Draw',
          'Camera',
          'Symbol',
          'Shapes',
          'Developer',
          'Split window',
          'Refresh all',
          'Subtotal',
          'Fill',
          'Error checking',
          'Print area',
          'Consolidate',
        ]),
      ]
        .filter((n) => n.toLowerCase().includes(search.toLowerCase()))
        .map((n) => (
          <button key={n} onClick={() => (names.includes(n) ? tab(n) : open(n))}>
            {n}
          </button>
        ))}
    </>
  );
}
