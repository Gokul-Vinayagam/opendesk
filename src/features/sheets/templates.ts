import { blankBook, address, type Book } from './model';
export const templates: Record<string, (string | number)[][]> = {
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
export function templateBook(name: string): Book {
  const book = blankBook(name),
    sheet = book.sheets[0];
  (templates[name] ?? []).forEach((row, r) =>
    row.forEach((v, c) => {
      sheet.cells[address(r, c)] = {
        input: String(v),
        style: r === 0 ? { bold: true, background: '#dceee4' } : undefined,
      };
    }),
  );
  sheet.freeze = 1;
  return book;
}
