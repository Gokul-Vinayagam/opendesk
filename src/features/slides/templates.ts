import { deck, slide, item, type Deck } from './model';
export const templates = {
  'Project proposal': ['The opportunity', 'Proposed solution', 'Delivery plan', 'Next steps'],
  'Quarterly review': ['Results at a glance', 'What worked', 'What we learned', 'Next quarter'],
  'Lesson plan': ['Learning objectives', 'Key concepts', 'Worked example', 'Practice and recap'],
  'Pitch deck': ['The problem', 'Our approach', 'Market opportunity', 'Business model', 'The ask'],
  Portfolio: ['About me', 'Selected work', 'Process and skills', 'Get in touch'],
  'Team briefing': ['Today’s agenda', 'Progress', 'Decisions needed', 'Actions and owners'],
};
export const themes = {
  Forest: ['#f5faf6', '#184a33', '#d3eadc'],
  Ocean: ['#f2f8ff', '#164671', '#d4e8ff'],
  Plum: ['#faf5fc', '#542166', '#ecd8f2'],
  Midnight: ['#101b2c', '#ffffff', '#203451'],
} as const;
export function applyTheme(d: Deck, name: keyof typeof themes): Deck {
  const [bg, ink, accent] = themes[name];
  return {
    ...d,
    ...(d.master
      ? {
          master: d.master.map((o) =>
            o.kind === 'image' ? o : { ...o, color: ink, fill: o.kind === 'text' ? bg : accent },
          ),
        }
      : {}),
    slides: d.slides.map((s) => ({
      ...s,
      background: bg,
      items: s.items.map((o) =>
        o.kind === 'image' ? o : { ...o, color: ink, fill: o.kind === 'text' ? bg : accent },
      ),
    })),
  };
}
export function fromTemplate(name: keyof typeof templates): Deck {
  const d = deck(name);
  d.slides = templates[name].map((title, index) => ({
    ...slide(),
    name: title,
    items: [
      { ...item('rect'), x: 0, y: 0, width: 24, height: 720 },
      { ...item(), text: title, x: 80, y: 64, width: 1080, height: 110, fontSize: 52, bold: true },
      {
        ...item(),
        text: 'Add your message here.\nUse examples, evidence and clear next steps.',
        x: 80,
        y: 220,
        width: 1080,
        height: 340,
        fontSize: 32,
      },
      { ...item(), text: String(index + 1), x: 1160, y: 650, width: 60, height: 40, fontSize: 20 },
    ],
  }));
  return applyTheme(d, 'Forest');
}
