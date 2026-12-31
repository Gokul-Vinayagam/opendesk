import { test, expect } from '@playwright/test';
import { Document, Paragraph, TextRun, Packer, AlignmentType } from 'docx';

test('Writer opens a DOCX with two differently formatted runs as editable text', async ({
  page,
}) => {
  const buffer = await Packer.toBuffer(
    new Document({
      sections: [
        {
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: 'Blue', color: '1845BF', size: 32 }),
                new TextRun({ text: 'Gold', color: 'B07A00', size: 22 }),
              ],
            }),
          ],
        },
      ],
    }),
  );
  await page.goto('/writer/');
  await page
    .getByLabel('Import Writer document')
    .setInputFiles({
      name: 'Two colors.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer,
    });
  await page.getByRole('button', { name: 'Create imported copy' }).click();
  const body = page.getByRole('textbox', { name: 'Document content' });
  await expect(body).toContainText('BlueGold');
  await expect(body.locator('p').first()).toHaveCSS('text-align', 'right');
  await expect(body.getByText('Blue', { exact: true })).toHaveCSS('color', 'rgb(24, 69, 191)');
  await expect(body.getByText('Gold', { exact: true })).toHaveCSS('color', 'rgb(176, 122, 0)');
  await body.press('End');
  await page.keyboard.insertText('!');
  await expect(body).toContainText('!');
});
