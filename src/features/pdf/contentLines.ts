import { pdfLiteral } from './pdfLiteral';
import { textOperator } from './textOperator';
function unsupported(): never {
  throw Error('Unsupported PDF command');
}
// PDF whitespace separates tokens, not instructions. Keep string operands intact
// so parentheses, comments and operator names inside text cannot become commands.
export function contentLines(source: string) {
  const commands: string[] = [],
    args: string[] = [];
  const tagging =
    /<<[\t\n\f\r ]*\/MCID[\t\n\f\r ]+([0-9]{1,10})[\t\n\f\r ]*>>[\t\n\f\r ]*BDC(?=$|[\t\n\f\r ()<>[\]%/])/y;
  const word = /\/?[^\s()[\]<>%/{}]+/y;
  const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
  let i = 0,
    array = false,
    marked = 0,
    tokens = 0;
  while (i < source.length) {
    const c = source[i];
    if (c.charCodeAt(0) > 126) unsupported();
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '%') {
      while (i < source.length && !/[\r\n]/.test(source[i])) i++;
      continue;
    }
    if (++tokens > 250000 || args.length > 12000) unsupported();
    if (c === '(') {
      const literal = pdfLiteral(source, i);
      if (!literal || literal.bytes.some((b) => b > 255)) unsupported();
      const raw = source.slice(i, literal.end);
      args.push(
        /[^ -~]/.test(raw)
          ? '<' + literal.bytes.map((v) => v.toString(16).padStart(2, '0')).join('') + '>'
          : raw,
      );
      i = literal.end;
      continue;
    }
    // Only structural identifiers are portable through a text replacement.
    // ActualText, Alt, optional content and indirect properties need separate handling.
    if (c === '<' && source[i + 1] === '<') {
      tagging.lastIndex = i;
      const tag = tagging.exec(source);
      if (
        !tag ||
        Number(tag[1]) > 2147483647 ||
        array ||
        args.length !== 1 ||
        !/^\/[\w-]+$/.test(args[0]) ||
        ++marked > 64
      )
        unsupported();
      commands.push(args[0] + ' << /MCID ' + tag[1] + ' >> BDC');
      args.length = 0;
      i = tagging.lastIndex;
      continue;
    }
    if (c === '<') {
      const end = source.indexOf('>', i + 1);
      if (end < 0 || /[^A-Fa-f\d \t\r\n\f]/.test(source.slice(i + 1, end))) unsupported();
      args.push(source.slice(i, end + 1).replace(/\s/g, ''));
      i = end + 1;
      continue;
    }
    if (c === '[' || c === ']') {
      if (array === (c === '[')) unsupported();
      array = c === '[';
      args.push(c);
      i++;
      continue;
    }
    word.lastIndex = i;
    const item = word.exec(source)?.[0];
    if (!item || /[^ -~]/.test(item)) unsupported();
    i = word.lastIndex;
    if (item.startsWith('/') || number.test(item)) {
      args.push(item);
      continue;
    }
    if (item === '"') {
      if (
        array ||
        args.length !== 3 ||
        !number.test(args[0]) ||
        !number.test(args[1]) ||
        textOperator(args[2] + ' Tj', []) === undefined
      )
        unsupported();
      commands.push(args[0] + ' Tw', args[1] + ' Tc', 'T*', args[2] + ' Tj');
      args.length = 0;
      continue;
    }
    if (item === 'BMC' && (args.length !== 1 || !/^\/[\w-]+$/.test(args[0]) || ++marked > 64))
      unsupported();
    if (item === 'EMC' && (args.length || --marked < 0)) unsupported();
    if (array || !/^[A-Za-z][A-Za-z0-9]*\*?$|^'$/.test(item) || /^(BI|EI|ID|BDC|BX|EX)$/.test(item))
      unsupported();
    const command = [...args, item].join(' ');
    if (['TJ', 'Tj', "'"].includes(item)) {
      if (textOperator(command, []) === undefined) unsupported();
    } else if (/[()<>]/.test(command) || (command.includes('[') && item !== 'd')) unsupported();
    if ((item === 'BT' || item === 'ET') && args.length) unsupported();
    if (item === 'Tf' && !/^\/[\w-]+\s+[\d.]+\s+Tf$/.test(command)) unsupported();
    commands.push(command);
    args.length = 0;
  }
  if (args.length || array || marked) unsupported();
  return commands.join('\n');
}
