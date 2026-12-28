import { PDFDocument, PDFName as N, PDFHexString, PDFString, PDFArray, PDFDict } from 'pdf-lib';
import {
  Certificate,
  ContentInfo,
  SignedData,
  SignerInfo,
  IssuerAndSerialNumber,
  EncapsulatedContentInfo,
} from 'pkijs';
import { fromBER } from 'asn1js';
import type { Request } from './types';
import { reject } from './objects';
const hex = (data: Uint8Array) => Array.from(data, (b) => b.toString(16).padStart(2, '0')).join('');
const join = (b: Uint8Array, a: number, c: number) => {
  const combined = new Uint8Array(a + b.length - c);
  combined.set(b.subarray(0, a));
  combined.set(b.subarray(c), a);
  return combined.buffer;
};
async function der(file: File | undefined, tag: string) {
  if (!file || file.size > 128000)
    return reject('Choose a certificate and an unencrypted PKCS#8 RSA key, each under 128 KB.');
  const bytes = await file.arrayBuffer();
  const text = new TextDecoder().decode(bytes);
  if (!text.startsWith('-----')) return bytes;
  const match = new RegExp(
    '^-----BEGIN ' + tag + '-----([A-Za-z0-9+/=\\s]+)-----END ' + tag + '-----\\s*$',
  ).exec(text);
  if (!match) return reject('Use a single ' + tag + ' file in PEM or DER format.');
  return Uint8Array.from(atob(match[1].replace(/\s/g, '')), (c) => c.charCodeAt(0)).buffer;
}
export async function readCertificate(file: File) {
  const cert = Certificate.fromBER(await der(file, 'CERTIFICATE'));
  const hash = hex(
    new Uint8Array(await crypto.subtle.digest('SHA-256', cert.toSchema().toBER(false))),
  );
  const name = cert.subject.typesAndValues.map((v) => String(v.value.valueBlock.value)).join(', ');
  return { cert, hash, name };
}
export async function sign(doc: PDFDocument, r: Request) {
  const { cert } = await readCertificate(r.file!);
  if (cert.notBefore.value > new Date() || cert.notAfter.value < new Date())
    reject('Certificate outside its validity period.');
  const raw = await der(r.keyFile, 'PRIVATE KEY');
  const key = await crypto.subtle
    .importKey('pkcs8', raw, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
    .finally(() => new Uint8Array(raw).fill(0));
  if ((key.algorithm as RsaHashedKeyAlgorithm).modulusLength < 2048)
    reject('Use an RSA key of at least 2048 bits.');
  const ctx = doc.context,
    page = doc.getPage(r.index);
  const slot = '0'.repeat(32768);
  const sig = ctx.register(
    ctx.obj({
      Type: 'Sig',
      Filter: 'Adobe.PPKLite',
      SubFilter: 'adbe.pkcs7.detached',
      ByteRange: [0, 1111111111, 2222222222, 3333333333],
      Contents: PDFHexString.of(slot),
      M: PDFString.fromDate(new Date()),
      Reason: PDFHexString.fromText(r.text || 'Approved'),
    }),
  );
  const field = ctx.register(
    ctx.obj({
      Type: 'Annot',
      Subtype: 'Widget',
      FT: 'Sig',
      Rect: [0, 0, 0, 0],
      F: 4,
      P: page.ref,
      T: PDFHexString.fromText('Signed-' + crypto.randomUUID()),
      V: sig,
    }),
  );
  page.node.addAnnot(field);
  const form = doc.catalog.getOrCreateAcroForm();
  form.addField(field);
  form.dict.set(N.of('SigFlags'), ctx.obj(3));
  const bytes = await doc.save({ useObjectStreams: false, updateFieldAppearances: false });
  const ascii = new TextDecoder('latin1').decode(bytes);
  const tag = '[ 0 1111111111 2222222222 3333333333 ]',
    pos = ascii.indexOf(tag);
  const a = ascii.indexOf('<' + slot + '>'),
    b = a + slot.length + 2;
  if (
    pos < 0 ||
    a < pos ||
    ascii.lastIndexOf(tag) !== pos ||
    ascii.lastIndexOf('<' + slot + '>') !== a
  )
    reject('Cannot isolate the signature placeholder.');
  bytes.set(
    new TextEncoder().encode(
      ('[ 0 ' + a + ' ' + b + ' ' + (bytes.length - b) + ' ]').padEnd(tag.length),
    ),
    pos,
  );
  const cms = new SignedData({
    version: 1,
    encapContentInfo: new EncapsulatedContentInfo({ eContentType: '1.2.840.113549.1.7.1' }),
    certificates: [cert],
    signerInfos: [
      new SignerInfo({
        version: 1,
        sid: new IssuerAndSerialNumber({ issuer: cert.issuer, serialNumber: cert.serialNumber }),
      }),
    ],
  });
  await cms.sign(key, 0, 'SHA-256', join(bytes, a, b));
  const encoded = hex(
    new Uint8Array(
      new ContentInfo({ contentType: '1.2.840.113549.1.7.2', content: cms.toSchema() })
        .toSchema()
        .toBER(false),
    ),
  );
  if (encoded.length > slot.length) reject('Certificate too large.');
  bytes.set(new TextEncoder().encode(encoded), a + 1);
  const result = bytes.slice().buffer;
  if (!(await checkSignature(result)))
    reject('Signature verification failed. Check the key and certificate.');
  return result;
}
export async function checkSignature(
  input: ArrayBuffer,
  report?: (fingerprint: string, expiry: Date) => void,
) {
  const doc = await PDFDocument.load(input, { updateMetadata: false });
  const sigs = doc.context
    .enumerateIndirectObjects()
    .map(([, o]) => o)
    .filter((o): o is PDFDict => o instanceof PDFDict && o.has(N.of('ByteRange')));
  if (sigs.length !== 1) return reject('Requires one detached signature covering the whole file.');
  const sig = sigs[0],
    bytes = new Uint8Array(input);
  if (sig.get(N.of('SubFilter'))?.toString() !== '/adbe.pkcs7.detached')
    reject('Only detached PKCS#7 signatures are supported.');
  const ranges = sig.lookup(N.of('ByteRange'), PDFArray).asArray().map(Number);
  const [start, a, b, n] = ranges;
  if (
    ranges.length !== 4 ||
    start !== 0 ||
    !ranges.every(Number.isSafeInteger) ||
    a < 1 ||
    a >= b ||
    n <= 0 ||
    b + n !== bytes.length ||
    b - a > 1000000
  )
    return false;
  const stored = sig.lookup(N.of('Contents'), PDFHexString).asBytes();
  const gap = new TextDecoder().decode(bytes.subarray(a, b));
  if (gap.toLowerCase() !== '<' + hex(stored) + '>') return false;
  const info = new ContentInfo({ schema: fromBER(stored).result });
  const cms = new SignedData({ schema: info.content });
  if (
    info.contentType !== '1.2.840.113549.1.7.2' ||
    cms.encapContentInfo.eContent ||
    cms.signerInfos.length !== 1
  )
    return false;
  const options = { signer: 0, data: join(bytes, a, b), checkChain: false };
  if (!report) return cms.verify(options);
  const details = await cms.verify({ ...options, extendedMode: true });
  const cert = details.signerCertificate;
  if (details.signatureVerified && cert) {
    const fingerprint = hex(
      new Uint8Array(await crypto.subtle.digest('SHA-256', cert.toSchema().toBER(false))),
    );
    report(fingerprint, cert.notAfter.value);
  }
  return details.signatureVerified === true;
}
