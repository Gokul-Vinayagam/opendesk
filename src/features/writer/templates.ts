import { paragraph, type WriterNode } from './model';
const heading = (text: string, level = 1): WriterNode => ({
  type: 'heading',
  attrs: { level },
  content: [{ type: 'text', text }],
});
const blocks = (title: string, sections: string[]): WriterNode => ({
  type: 'doc',
  content: [
    heading(title),
    ...sections.flatMap((text) => [heading(text, 2), paragraph('Add your details here.')]),
  ],
});
const brief = (name: string, title: string, sections: string[][]) => ({
  name,
  category: 'Business',
  body: {
    type: 'doc',
    content: [
      heading(title),
      ...sections.flatMap(([topic, detail]) => [heading(topic, 2), paragraph(detail)]),
    ],
  },
});
export const templates = [
  {
    name: 'Resume',
    category: 'Career',
    body: blocks('Your name', [
      'Contact information',
      'Professional summary',
      'Experience',
      'Education',
      'Skills',
    ]),
  },
  {
    name: 'Curriculum vitae',
    category: 'Career',
    body: blocks('Curriculum vitae', [
      'Contact information',
      'Education',
      'Research experience',
      'Publications',
      'Awards',
      'References',
    ]),
  },
  {
    name: 'Cover letter',
    category: 'Career',
    body: blocks('Application for [role]', [
      'Your name and contact details',
      'Date and recipient',
      'Why this role',
      'Relevant experience',
      'Closing and signature',
    ]),
  },
  {
    name: 'Business letter',
    category: 'Business',
    body: blocks('Business correspondence', [
      'Sender and recipient',
      'Date and subject',
      'Message',
      'Next steps',
      'Signature',
    ]),
  },
  {
    name: 'Report',
    category: 'Business',
    body: blocks('Report title', [
      'Executive summary',
      'Background',
      'Findings',
      'Recommendations',
      'Appendix',
    ]),
  },
  {
    name: 'Meeting minutes',
    category: 'Planning',
    body: blocks('Meeting minutes', [
      'Date, time and attendees',
      'Agenda',
      'Discussion',
      'Decisions',
      'Actions and owners',
      'Next meeting',
    ]),
  },
  {
    name: 'Project proposal',
    category: 'Business',
    body: blocks('Project proposal', [
      'Overview',
      'Objectives',
      'Scope and deliverables',
      'Schedule',
      'Budget',
      'Success measures',
    ]),
  },
  {
    name: 'Invoice',
    category: 'Business',
    body: {
      type: 'doc',
      content: [
        heading('Invoice'),
        paragraph('From: [business]    To: [customer]'),
        paragraph('Invoice number: [number]    Date: [date]'),
        {
          type: 'table',
          content: [
            ['Description', 'Quantity', 'Rate', 'Amount'],
            ['[Item]', '1', '0.00', '0.00'],
          ].map((row, i) => ({
            type: 'tableRow',
            content: row.map((text) => ({
              type: i ? 'tableCell' : 'tableHeader',
              content: [paragraph(text)],
            })),
          })),
        },
        paragraph('Subtotal: [amount]    Tax: [amount]    Total due: [amount]'),
        paragraph('Payment terms: [terms]'),
      ],
    } as WriterNode,
  },
  {
    name: 'Academic assignment',
    category: 'Education',
    body: blocks('Assignment title', [
      'Student and course',
      'Introduction',
      'Discussion',
      'Conclusion',
      'References',
    ]),
  },
  {
    name: 'Research document',
    category: 'Education',
    body: blocks('Research title', [
      'Authors',
      'Abstract',
      'Introduction',
      'Methods',
      'Results',
      'Discussion',
      'References',
    ]),
  },
  {
    name: 'Agreement outline',
    category: 'Business',
    body: blocks('Agreement outline', [
      'Parties',
      'Purpose and scope',
      'Deliverables and responsibilities',
      'Schedule and payment',
      'Term and changes',
      'Review and signatures',
    ]),
  },
  brief('Decision memo', 'Approve a second evening shift', [
    [
      'Decision requested',
      'Approve a six-week trial by 8 April. Operations will assign a shift lead.',
    ],
    [
      'Evidence',
      'Thirty-two orders missed the dispatch window last month. Twenty-six arrived after 4 pm.',
    ],
    [
      'Cost and review',
      'Cap overtime at 24 hours weekly. Continue only if late dispatches fall below ten per month.',
    ],
  ]),
  brief('Incident review', 'Dispatch delay • 12 May', [
    ['Impact', 'Fourteen parcels left a day late. Support contacted all affected customers.'],
    ['Timeline', '09:10  Queue stopped.  09:45  Backup labels issued.  11:20  Queue restored.'],
    [
      'Prevention',
      'Warehouse lead to test a spare printer each Friday and record results in the shift log.',
    ],
  ]),
  brief('Project charter', 'Community reading room', [
    [
      'Outcome',
      'Open a 24-seat study space by September with accessible seating and evening hours.',
    ],
    ['Scope', 'Refit the existing room. Keep the lending counter and catalogue unchanged.'],
    [
      'Milestones',
      'Facilities confirms the plan in June. Volunteers run a two-week pilot in August.',
    ],
    ['Acceptance', 'The library manager signs off after a walkthrough and a full-capacity trial.'],
  ]),
];
