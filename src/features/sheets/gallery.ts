export const sheetsType = 'application/x-opendesk-sheets+json';
export const templates: Record<string, (string | number)[][]> = {
  'Stock reorder plan': [
    [
      'Part',
      'On hand',
      'Weekly use',
      'Lead weeks',
      'Safety stock',
      'Order now',
      'Unit cost',
      'Spend',
    ],
    ['Chain', 16, 6, 3, 5, '=MAX(0,C2*D2+E2-B2)', 12, '=F2*G2'],
    ['Cable', 48, 12, 2, 10, '=MAX(0,C3*D3+E3-B3)', 3, '=F3*G3'],
    ['Brake pad', 8, 7, 2, 4, '=MAX(0,C4*D4+E4-B4)', 5, '=F4*G4'],
    ['Total', '', '', '', '', '=SUM(F2:F4)', '', '=SUM(H2:H4)'],
  ],
  'Cash runway': [
    ['Month', 'Opening', 'Receipts', 'Payments', 'Closing'],
    ['April', 50000, 7000, 11200, '=B2+C2-D2'],
    ['May', '=E2', 8300, 12600, '=B3+C3-D3'],
    ['June', '=E3', 9700, 13000, '=B4+C4-D4'],
  ],
  'Quote comparison': [
    ['Supplier', 'Units', 'Unit cost', 'Delivery', 'Total'],
    ['North', 150, 14, 90, '=B2*C2+D2'],
    ['South', 150, 13, 175, '=B3*C3+D3'],
    ['Best price', '', '', '', '=MIN(E2:E3)'],
  ],
  'Capacity plan': [
    ['Team', 'People', 'Hours each', 'Booked', 'Hours free'],
    ['Studio', 4, 35, 115, '=B2*C2-D2'],
    ['Operations', 3, 35, 92, '=B3*C3-D3'],
    ['Total', '=SUM(B2:B3)', '', '=SUM(D2:D3)', '=SUM(E2:E3)'],
  ],
  'Monthly budget': [
    ['Category', 'Planned', 'Actual', 'Remaining'],
    ['Housing', 1200, 1150, '=B2-C2'],
    ['Food', 400, 350, '=B3-C3'],
    ['Transport', 150, 120, '=B4-C4'],
    ['Total', '=SUM(B2:B4)', '=SUM(C2:C4)', '=SUM(D2:D4)'],
  ],
  'Project tracker': [
    ['Task', 'Owner', 'Status', 'Hours'],
    ['Research', 'Team', 'In progress', 8],
    ['Design', 'Team', 'Planned', 12],
    ['Build', 'Team', 'Planned', 24],
    ['Total', '', '', '=SUM(D2:D4)'],
  ],
  Invoice: [
    ['Description', 'Quantity', 'Rate', 'Amount'],
    ['Consulting', 8, 50, '=B2*C2'],
    ['Design', 4, 75, '=B3*C3'],
    ['Subtotal', '', '', '=SUM(D2:D3)'],
  ],
  Inventory: [
    ['Item', 'Opening', 'Received', 'Sold', 'Available'],
    ['Notebook', 100, 25, 40, '=B2+C2-D2'],
    ['Pen', 200, 50, 75, '=B3+C3-D3'],
  ],
  'Grade book': [
    ['Student', 'Assignment', 'Exam', 'Average'],
    ['Alex', 85, 90, '=AVERAGE(B2:C2)'],
    ['Sam', 88, 92, '=AVERAGE(B3:C3)'],
  ],
  'Weekly planner': [
    ['Day', 'Priority', 'Task', 'Done'],
    ['Monday', 'High', 'Plan the week', 'No'],
    ['Tuesday', 'Medium', 'Review progress', 'No'],
  ],
  'Sales report': [
    ['Month', 'Product A', 'Product B', 'Total'],
    ['January', 1200, 900, '=SUM(B2:C2)'],
    ['February', 1400, 1100, '=SUM(B3:C3)'],
    ['March', 1600, 1300, '=SUM(B4:C4)'],
  ],
  'Savings goal': [
    ['Goal', 'Target', 'Saved', 'Progress'],
    ['Emergency fund', 10000, 2500, '=C2/B2'],
    ['Travel', 2000, 500, '=C3/B3'],
  ],
};
