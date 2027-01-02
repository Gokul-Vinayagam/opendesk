import { contentLines } from './contentLines';

// Preserve all 256 possible character codes until PDF string tokens have
// been parsed. A UTF-8 decoder could silently replace lone WinAnsi bytes.
export function contentBytes(data: Uint8Array) {
  if (data.length > 4000000) throw Error('Page stream exceeds the editing limit.');
  let source = '';
  for (let i = 0; i < data.length; i += 16384)
    source += String.fromCharCode(...data.subarray(i, i + 16384));
  return contentLines(source);
}
