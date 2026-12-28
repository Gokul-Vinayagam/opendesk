import { additional } from './sampleBriefs';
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
  brief('Decision record', 'Pilot a Saturday repair clinic', [
    [
      'Decision needed',
      'Approve a two-week trial at the community workshop with four repair stations.',
    ],
    ['Evidence', 'Of 35 recent requests, 19 came from people unable to attend weekday sessions.'],
    [
      'Alternatives',
      'An evening session would use fewer volunteer hours but excludes younger riders.',
    ],
    [
      'Owner and review',
      'Mira will report attendance, cost per repair and unresolved issues on 15 May. Continue if each session serves at least 12 riders.',
    ],
  ]),
  brief('Incident review', 'Delayed pickup notifications', [
    ['Impact', 'Between 09:10 and 09:55, customers received pickup alerts up to 45 minutes late.'],
    [
      'Timeline',
      '09:10 · Queue stopped draining. 09:25 · Support escalated. 09:55 · Pending messages delivered.',
    ],
    [
      'Contributing factors',
      'The existing alert tracked failed deliveries and missed growing queue age.',
    ],
    ['Follow-up', 'Operations will test an alert for the oldest pending message by Friday.'],
  ]),
  brief('Weekly update', 'Reading room · Week 4', [
    ['Progress', 'Opened two evening sessions and welcomed 46 new members.'],
    ['Attention needed', 'The waiting list for the Saturday group now exceeds available seats.'],
    [
      'Next week',
      'Anita will confirm a second room on Tuesday. Ravi will contact families by Thursday.',
    ],
  ]),
  brief('Creative brief', 'A neighbourhood walking map', [
    ['Audience', 'First-time visitors arriving by bus who have one hour to explore.'],
    ['Deliverables', 'An accessible A4 map with six stops and a mobile edition with large labels.'],
    [
      'Acceptance test',
      'Ask five visitors to find the library unaided. Revise any confusing turn before printing.',
    ],
  ]),
  ...additional.map(([name, title, sections]) => brief(name, title, sections)),
];
