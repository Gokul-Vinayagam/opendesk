import { titles, copy } from './sampleDecks';
import { deck, slide, item, type Deck } from './model';
export const templates = {
  'Project proposal': ['The opportunity', 'Proposed solution', 'Delivery plan', 'Next steps'],
  'Quarterly review': ['Results at a glance', 'What worked', 'What we learned', 'Next quarter'],
  'Lesson plan': ['Learning objectives', 'Key concepts', 'Worked example', 'Practice and recap'],
  'Pitch deck': ['The problem', 'Our approach', 'Market opportunity', 'Business model', 'The ask'],
  Portfolio: ['About me', 'Selected work', 'Process and skills', 'Get in touch'],
  'Team briefing': ['Today’s agenda', 'Progress', 'Decisions needed', 'Actions and owners'],
  'Research briefing': ['Field study', 'Method', 'Observations', 'Next experiment'],
  'Service review': ['Support quality', 'Resolution time', 'Repeat requests', 'Decision'],
  'Product launch': ['Open day', 'Audience', 'Launch sequence', 'Measures'],
  'Field report': ['River watch', 'Site comparison', 'Data quality', 'Next visit'],
  'Budget request': ['Workshop funding', 'Demand', 'Cost breakdown', 'Approval'],
  'Training workshop': ['Safer cycling', 'Route planning', 'Practice', 'Reflection'],
  'Project retrospective': ['Library launch', 'Strengths', 'Obstacles', 'Next sprint'],
  ...titles,
};
export const themes = {
  Graphite: ['#161616', '#fafafa', '#4a272a'],
  Lagoon: ['#f0fcfc', '#083d43', '#9ee5dc'],
  Forest: ['#f5faf6', '#184a33', '#d3eadc'],
  Ocean: ['#f2f8ff', '#164671', '#d4e8ff'],
  Plum: ['#faf5fc', '#542166', '#ecd8f2'],
  Ember: ['#fff6ef', '#62220e', '#ffdabd'],
  Midnight: ['#101b2c', '#ffffff', '#203451'],
  Slate: ['#eaf0f9', '#132840', '#b9cee6'],
  Citrus: ['#fbfdda', '#25422b', '#d8ed67'],
  Coral: ['#fff2f4', '#661e3c', '#ffbaca'],
  Ink: ['#ffffff', '#101317', '#dfe4e7'],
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
type Template = keyof typeof templates;
const content: Record<Template, string[]> = {
  ...copy,
  'Project proposal': [
    'A shared library for the team',
    'Collect approved materials in one searchable place.',
    'Start with one team, then expand after a two-week trial.',
    'Choose a pilot lead and agree on a review date.',
  ],
  'Quarterly review': [
    'From first visit to repeat use',
    'The shorter onboarding flow helped new teams finish setup.',
    'Teams need more guidance when importing their first file.',
    'Test a guided import and measure completion.',
  ],
  'Lesson plan': [
    'How a city saves water',
    'Compare rainfall, storage and daily use.',
    'Trace the journey of a litre of rainwater.',
    'Design a collection system for your school.',
  ],
  'Pitch deck': [
    'A better route to fresh food',
    'Connect local growers with neighbourhood shops.',
    'Start with shops within a single delivery area.',
    'Charge a flat delivery fee for each pooled order.',
    'Recruit three stores for the first delivery route.',
  ],
  Portfolio: [
    'A practice built on curiosity',
    'Wayfinding for a public library',
    'From interviews and sketches to prototypes and testing.',
    'Let’s discuss your next design challenge.',
  ],
  'Team briefing': [
    'Launch readiness',
    'The first release is ready for a final review.',
    'Confirm who will handle support on launch day.',
    'Assign each follow-up and set a deadline.',
  ],
  'Research briefing': [
    'How do people find the returns desk?',
    'Observe ten visits from the main entrance. Time each route with consent.',
    'Six visitors paused at the stairs. Four asked for directions.',
    'Move the sign to the stairwell and repeat the study on Friday.',
  ],
  'Service review': [
    'April operations report',
    'Median wait fell from 18 to 11 minutes after the shift change.',
    'One in five follow-ups concerned a missing receipt.',
    'Pilot instant receipts for two weeks. Review repeat calls on 15 May.',
  ],
  'Product launch': [
    'A repair workshop for every block',
    'Start with residents who own a bike and have no space for tools.',
    'Invite neighbours on Monday. Run two Saturday sessions with four repair stations.',
    'Count completed repairs and repeat bookings after 30 days.',
  ],
  'Field report': [
    'Spring water survey · 12 sites',
    'Eight sites met the clarity target. Four near the bridge need another visit.',
    'Two readings followed heavy rain. Repeat them in dry weather before comparing seasons.',
    'Take duplicate samples upstream and at the bridge on 14 June.',
  ],
  'Budget request': [
    'Fund a six-week repair clinic',
    'The waiting list grew from 18 to 46 households in May.',
    'Tools cost 480. Materials cost 320. Volunteers will cover staffing.',
    'Approve 800 by Friday. Review cost per repair at week three.',
  ],
  'Training workshop': [
    'Build confidence on short city trips',
    'Compare two routes to the station. Mark crossings, protected lanes and difficult turns.',
    'Ride in pairs on the closed course. Swap roles after the second lap.',
    'Name one route you will try this week and one skill to practise first.',
  ],
  'Project retrospective': [
    'The first month at the pop-up library',
    'Volunteers opened on time for all 12 sessions. Saturday visits doubled.',
    'Manual checkout took six minutes per family at peak times.',
    'Test a second checkout desk next Saturday and measure the longest wait.',
  ],
};
const palettes = [
  ['#153e37', '#bbf16b', '#64b797'],
  ['#1c3760', '#a3ccff', '#597db4'],
  ['#692a1d', '#ffcb84', '#df805b'],
  ['#401964', '#e3c7ff', '#a57fc4'],
  ['#152d46', '#6ce6d5', '#429c9a'],
  ['#532235', '#ffc8da', '#c87b91'],
  ['#34295d', '#dfd2ff', '#9586ca'],
  ['#163749', '#ffdf78', '#43a094'],
  ['#76254c', '#ffc0ab', '#df714f'],
  ['#103734', '#99ebce', '#5bb597'],
  ['#24242c', '#ffcc96', '#ea845c'],
  ['#4b2917', '#ffebaa', '#d29e55'],
  ['#181952', '#c2d5ff', '#8a8fde'],
];
export function fromTemplate(name: Template): Deck {
  const d = deck(name);
  const variant = Object.keys(templates).indexOf(name);
  const [ink, light, mid] = palettes[variant % palettes.length];
  const background = '#f5faf6';
  const text = (
    value: string,
    x: number,
    y: number,
    width: number,
    height: number,
    fontSize: number,
    bold = false,
  ) => ({
    ...item(),
    text: value,
    x,
    y,
    width,
    height,
    fontSize,
    bold,
    color: ink,
    fill: background,
  });
  const shape = (
    x: number,
    y: number,
    width: number,
    height: number,
    fill: string,
    round = false,
  ) => ({ ...item(round ? 'ellipse' : 'rect'), x, y, width, height, fill });
  d.slides = templates[name].map((title, i) => {
    const cover = i === 0;
    const visual = cover
      ? [
          shape(790, 0, 490, 720, ink),
          ...Array.from({ length: 6 }, (_, j) => {
            const column = j % 2,
              row = Math.floor(j / 2),
              n = (j + variant) % 3;
            return shape(
              839 + column * 196,
              66 + row * 196,
              196,
              196,
              [light, mid, background][n],
              n !== variant % 2,
            );
          }),
        ]
      : [shape(80, 220, 1120, 12, mid), shape(80, 580, 240 * i, 18, ink)];
    return {
      ...slide(),
      name: title,
      background,
      items: [
        ...visual,
        text(name.toUpperCase(), 80, 70, 640, 45, 23, true),
        text(
          title,
          80,
          cover ? 205 : 115,
          cover ? 670 : 1120,
          cover ? 205 : 98,
          cover ? 74 : 62,
          true,
        ),
        text(
          content[name][i],
          80,
          cover ? 432 : 282,
          cover ? 620 : 1040,
          cover ? 130 : 230,
          cover ? 35 : 46,
        ),
        text(
          String(i + 1).padStart(2, '0') +
            '    /    ' +
            String(templates[name].length).padStart(2, '0'),
          80,
          620,
          240,
          45,
          22,
          true,
        ),
      ],
    };
  });
  return d;
}
