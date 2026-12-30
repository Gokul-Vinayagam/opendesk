import { currentRuns } from '../converter/richText';
import { writeShow } from './pptxShow';
import { isMedia, mediaExtension } from './media';
import { series } from './dataObjects';
import { visibleSlide, checkExpandedDeck } from './master';
import PptxGenJS from 'pptxgenjs';
import { readDeck, type Deck } from './model';
export async function pptxExport(input: Deck) {
  checkExpandedDeck(input);
  const d = readDeck(JSON.stringify(input)),
    p = new PptxGenJS();
  p.defineLayout({
    name: 'OPENDESK',
    width: d.widthInches ?? 13.333333,
    height: d.widthInches ? (d.widthInches * 9) / 16 : 7.5,
  });
  p.layout = 'OPENDESK';
  const ratio = ((d.widthInches ?? 1280 / 96) * 96) / 1280;
  p.author = 'OpenDesk';
  p.title = d.name;
  for (const s of d.slides) {
    const out = p.addSlide();
    let pictureIndex = 0;
    out.hidden = !!s.hidden;
    out.background = { color: s.background.slice(1) };
    const mediaNotes = visibleSlide(d, s)
      .items.filter((o) => isMedia(o) && (o.transcript || o.captions?.length))
      .map((o) =>
        [o.text, o.transcript, o.captions?.map((c) => c.text).join('\n')]
          .filter(Boolean)
          .join('\n'),
      )
      .join('\n\n');
    const notes = [s.notes, mediaNotes].filter(Boolean).join('\n\n');
    if (notes.length > 32767)
      throw new Error(
        'Slide notes and media transcripts exceed the PPTX notes export limit (32,767 characters).',
      );
    out.addNotes(notes);
    for (const o of visibleSlide(d, s).items) {
      const to = d.slides.findIndex((v) => v.id === o.jump);
      const box = {
        ...(o.link
          ? { hyperlink: { url: o.link } }
          : to >= 0
            ? { hyperlink: { slide: to + 1 } }
            : {}),
        x: (o.x * ratio) / 96,
        y: (o.y * ratio) / 96,
        w: (o.width * ratio) / 96,
        h: (o.height * ratio) / 96,
        rotate: o.rotation,
      };
      if (isMedia(o)) {
        if (o.rotation !== 0)
          throw new Error(
            'PPTX cannot retain rotated media. Set its rotation to zero, or save a native project.',
          );
        const extn = mediaExtension(o.src)!;
        if (!['wav', 'mp3', 'mp4'].includes(extn))
          throw new Error(
            'PPTX media export supports WAV, MP3 and MP4. Use a native project to retain OGG/WEBM playback.',
          );
        out.addMedia({
          ...box,
          type: o.kind === 'video' ? 'video' : 'audio',
          data: o.src,
          cover: o.poster,
          extn,
          objectName: o.text,
        });
      } else if (o.kind === 'table')
        out.addTable(
          o.rows!.map((row) => row.map((text) => ({ text }))),
          {
            ...box,
            rowH: (o.height * ratio) / 96 / o.rows!.length,
            fontSize: o.fontSize * ratio * 0.75,
            color: o.color.slice(1),
            fill: { color: o.fill.slice(1) },
            border: { color: o.color.slice(1), pt: 1 },
            margin: 0.03,
            autoPage: false,
          },
        );
      else if (o.kind === 'chart')
        out.addChart(
          o.chartKind === 'pie'
            ? p.ChartType.pie
            : o.chartKind === 'line'
              ? p.ChartType.line
              : p.ChartType.bar,
          o.chartKind === 'pie' ? series(o).slice(0, 1) : series(o),
          {
            ...box,
            showTitle: !!o.text,
            title: o.text,
            showLegend: true,
            catAxisLabelColor: o.color.slice(1),
            valAxisLabelColor: o.color.slice(1),
            chartColors: ['23845C', '3568B0', 'B85D32', '8753A3'],
            showValue: false,
            barDir: 'col',
            catAxisTitle: o.rows![0][0],
            showCatAxisTitle: true,
          },
        );
      else if (o.kind === 'image')
        out.addImage({
          ...box,
          flipH: o.flipH,
          flipV: o.flipV,
          objectName: 'OpenDeskPicture' + pictureIndex++,
          data: o.src,
          altText: o.text,
        });
      else if (o.kind === 'text' || o.text)
        out.addText(
          currentRuns(o)?.map((run) => ({
            text: run.text,
            options: {
              charSpacing: run.spacing === undefined ? undefined : run.spacing * ratio,
              highlight: run.highlight?.slice(1),
              baseline: run.baseline ? run.baseline * 20 : undefined,
              fontFace: run.face ?? o.face ?? 'Arial',
              underline:
                (run.underline ?? o.underline)
                  ? { style: 'sng' as const }
                  : { style: 'none' as const },
              strike: (run.strike ?? o.strike) ? ('sngStrike' as const) : (false as const),
              color: (run.color ?? o.color).slice(1),
              bold: run.bold ?? o.bold,
              italic: run.italic ?? o.italic,
              fontSize: (run.size ?? o.fontSize) * ratio * 0.75,
            },
          })) ?? o.text,
          {
            ...box,
            shape: o.shape
              ? p.ShapeType[o.shape]
              : o.kind === 'ellipse'
                ? p.ShapeType.ellipse
                : p.ShapeType.rect,
            fontSize: o.fontSize * ratio * 0.75,
            color: o.color.slice(1),
            fill: o.transparent ? undefined : { color: o.fill.slice(1) },
            bold: o.bold,
            italic: o.italic,
            shadow: o.shadow
              ? { type: 'outer', opacity: 0.38, blur: 2, angle: 45, offset: 2, color: '172335' }
              : undefined,
            underline: o.underline ? { style: 'sng' } : undefined,
            strike: o.strike ? 'sngStrike' : undefined,
            charSpacing: o.tracking ? o.tracking * ratio * 0.75 : undefined,
            lineSpacingMultiple: o.leading ? o.leading : undefined,
            align: o.align,
            margin: 0,
            breakLine: false,
            fontFace: o.face ?? 'Arial',
            valign: o.vertical ?? 'top',
          },
        );
      else
        out.addShape(
          o.shape
            ? p.ShapeType[o.shape]
            : o.kind === 'ellipse'
              ? p.ShapeType.ellipse
              : p.ShapeType.rect,
          {
            ...box,
            fill: { color: o.fill.slice(1) },
            line: { color: o.fill.slice(1) },
          },
        );
    }
  }
  const output = await p.write({ outputType: 'arraybuffer' });
  if (!(output instanceof ArrayBuffer)) throw new Error('PPTX export failed.');
  return writeShow(
    output,
    d.slides.map((s) => visibleSlide(d, s)),
  );
}
