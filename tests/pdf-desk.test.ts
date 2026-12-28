// @vitest-environment node
import { it, expect } from 'vitest';
import { PDFDocument, PDFName } from 'pdf-lib';
import { Certificate, AttributeTypeAndValue } from 'pkijs';
import { Integer, Utf8String } from 'asn1js';
import { defaults, range, type Action, type Request } from '../src/features/pdf/desk/types';
import { makePdf } from '../src/features/pdf/desk/pages';
import { checkSignature } from '../src/features/pdf/desk/certificate';
async function sample() {
  const doc = await PDFDocument.create();
  doc.addPage([400, 600]).drawText('Page one', { x: 80, y: 300 });
  doc.addPage([500, 700]).drawText('Page two', { x: 40, y: 150 });
  return (await doc.save()).slice().buffer;
}
const change = async (a: Action, opts: Partial<Request> = {}, input?: ArrayBuffer) =>
  makePdf(input ?? (await sample()), { ...defaults(a, 0), ...opts });
it('checks ranges and composes and extracts real pages', async () => {
  expect(range('2, 1-2', 2)).toEqual([1, 0]);
  expect(() => range('3-2', 3)).toThrow();
  const pages = [0, 1];
  expect(
    (await PDFDocument.load(await change('Reverse pages', { pages }))).getPage(0).getWidth(),
  ).toBe(500);
  expect((await PDFDocument.load(await change('Combine pages', { pages }))).getPageCount()).toBe(1);
  expect((await PDFDocument.load(await change('Split in half', { pages }))).getPageCount()).toBe(4);
  expect(
    (await PDFDocument.load(await change('Extract pages', { pages: [1] }))).getPage(0).getWidth(),
  ).toBe(500);
  expect((await PDFDocument.load(await change('Crop pages'))).getPage(0).getCropBox().width).toBe(
    376,
  );
  expect((await PDFDocument.load(await change('Insert blank'))).getPageCount()).toBe(3);
  expect((await PDFDocument.load(await change('Rotate left'))).getPage(0).getRotation().angle).toBe(
    270,
  );
});
it('adds interactive fields, outlines, watermarks and links in copies', async () => {
  for (const kind of ['Text', 'Checkbox', 'Dropdown', 'Radio', 'Signature']) {
    const fields = (
      await PDFDocument.load(await change('Create field', { text: 'Name', kind, value: 'One,Two' }))
    )
      .getForm()
      .getFields();
    expect(fields.map((f) => f.getName())).toEqual(['Name']);
  }
  const toc = await PDFDocument.load(await change('Table of contents'));
  expect(toc.getPageCount()).toBe(3);
  expect(toc.catalog.has(PDFName.of('Outlines'))).toBe(true);
  expect(toc.getPage(0).node.Annots()?.size()).toBe(2);
  const stamp = await change('Watermark', { text: 'DRAFT' });
  const cleared = await change('Delete watermark', {}, stamp);
  await expect(change('Delete watermark', {}, cleared)).rejects.toThrow(/watermark/);
  await expect(change('Link', { text: 'javascript:alert(1)' })).rejects.toThrow(/HTTP/);
});
it('signs an in-memory PDF using a temporary certificate and checks detached integrity', async () => {
  const keys = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const cert = new Certificate();
  cert.version = 2;
  cert.serialNumber = new Integer({ value: 1 });
  for (const section of [cert.issuer, cert.subject])
    section.typesAndValues.push(
      new AttributeTypeAndValue({ type: '2.5.4.3', value: new Utf8String({ value: 'Test only' }) }),
    );
  cert.notBefore.value = new Date(Date.now() - 60000);
  cert.notAfter.value = new Date(Date.now() + 60000);
  await cert.subjectPublicKeyInfo.importKey(keys.publicKey);
  await cert.sign(keys.privateKey, 'SHA-256');
  const bytes = await change('Sign with certificate', {
    file: new File([cert.toSchema().toBER(false)], 'test.cer'),
    keyFile: new File([await crypto.subtle.exportKey('pkcs8', keys.privateKey)], 'test.key'),
  });
  expect(await checkSignature(bytes)).toBe(true);
  let fingerprint = '';
  expect(
    await checkSignature(bytes, (h) => {
      fingerprint = h;
    }),
  ).toBe(true);
  expect(fingerprint).toMatch(/^[a-f0-9]{64}$/);
  new Uint8Array(bytes)[7] = 54;
  expect(await checkSignature(bytes)).toBe(false);
});

it('changes field properties without erasing the typed value', async () => {
  const doc = await PDFDocument.load(
    await change('Create field', { text: 'Member', kind: 'Text' }),
  );
  doc.getForm().getTextField('Member').setText('Jo');
  const output = await change(
    'Edit field',
    { text: 'Member', kind: 'Required' },
    (await doc.save()).slice().buffer,
  );
  const field = (await PDFDocument.load(output)).getForm().getTextField('Member');
  expect(field.isRequired()).toBe(true);
  expect(field.getText()).toBe('Jo');
});

it('provides icons for each ribbon command', async () => {
  const { icons } = await import('../src/features/pdf/desk/catalog');
  const { tabs } = await import('../src/features/pdf/desk/tabs');
  const { tools } = await import('../src/features/pdf/toolIcons');
  expect(
    Object.values(tabs)
      .flat(2)
      .filter((name) => !icons[name] && !tools[name]),
  ).toEqual([]);
});
