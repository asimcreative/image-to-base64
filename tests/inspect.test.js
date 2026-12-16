import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeBase64 } from '../js/lib/base64.js';
import { MAX_BYTES, analyzeInput, inspectFile } from '../js/lib/inspect.js';
import { FIXTURES, ascii } from './fixtures.js';

const b64 = (bytes) => encodeBase64(bytes);

test('inspectFile trusts the bytes over the name and browser type', () => {
  const check = inspectFile({ name: 'photo.png', type: 'image/png', bytes: FIXTURES.jpeg });
  assert.equal(check.ok, true);
  assert.equal(check.mime, 'image/jpeg');
  assert.equal(check.label, 'JPEG');
  assert.deepEqual(check.size, { width: 64, height: 48 });
  assert.match(check.warnings[0], /named as PNG but is really JPEG/);
});

test('inspectFile accepts every supported format without warnings', () => {
  for (const [key, mime] of [
    ['png', 'image/png'],
    ['gif89a', 'image/gif'],
    ['webpLossy', 'image/webp'],
    ['bmp', 'image/bmp'],
    ['ico', 'image/x-icon'],
    ['avif', 'image/avif'],
    ['svg', 'image/svg+xml'],
  ]) {
    const check = inspectFile({ name: `file.${mime.split('/')[1]}`, type: mime, bytes: FIXTURES[key] });
    assert.equal(check.ok, true, key);
    assert.equal(check.mime, mime, key);
    assert.deepEqual(check.warnings, [], key);
  }
});

test('inspectFile maps browser aliases before comparing', () => {
  const check = inspectFile({ name: 'icon.ico', type: 'image/vnd.microsoft.icon', bytes: FIXTURES.ico });
  assert.deepEqual(check.warnings, []);
  const jpg = inspectFile({ name: 'x.jpg', type: 'image/jpg', bytes: FIXTURES.jpeg });
  assert.deepEqual(jpg.warnings, []);
});

test('inspectFile falls back to the file name for unrecognised content', () => {
  const check = inspectFile({ name: 'odd.webp', type: '', bytes: ascii('not really webp') });
  assert.equal(check.ok, true);
  assert.equal(check.mime, 'image/webp');
  assert.match(check.warnings[0], /not recognised; using WebP from the file name/);
});

test('inspectFile rejects empty, non-image and huge files', () => {
  assert.equal(inspectFile({ name: 'a.png', type: 'image/png', bytes: new Uint8Array() }).error, 'The file is empty.');
  assert.equal(inspectFile({ name: 'doc.pdf', type: 'application/pdf', bytes: ascii('%PDF-1.4') }).error, 'This is a PDF document, not an image.');
  assert.match(inspectFile({ name: 'notes.txt', type: 'text/plain', bytes: ascii('hello') }).error, /does not look like an image/);
  const huge = { length: MAX_BYTES + 1 };
  assert.match(inspectFile({ name: 'big.png', type: 'image/png', bytes: /** @type {any} */ (huge) }).error, /larger than 50 MB/);
});

test('inspectFile warns about very large images', () => {
  const big = new Uint8Array(1024 * 1024 + 10);
  big.set(FIXTURES.png);
  const check = inspectFile({ name: 'big.png', type: 'image/png', bytes: big });
  assert.equal(check.ok, true);
  assert.match(check.warnings.at(-1), /Over 1 MB/);
});

test('analyzeInput decodes a data URI', () => {
  const result = analyzeInput(`data:image/gif;base64,${b64(FIXTURES.gif89a)}`);
  assert.equal(result.ok, true);
  assert.equal(result.source, 'data-uri');
  assert.equal(result.mime, 'image/gif');
  assert.equal(result.declaredMime, 'image/gif');
  assert.equal(result.label, 'GIF');
  assert.deepEqual(result.size, { width: 1, height: 1 });
  assert.deepEqual(result.bytes, FIXTURES.gif89a);
  assert.deepEqual(result.notes, []);
  assert.deepEqual(result.warnings, []);
});

test('analyzeInput decodes bare Base64 and detects the type', () => {
  const result = analyzeInput(b64(FIXTURES.webpLossless));
  assert.equal(result.ok, true);
  assert.equal(result.source, 'base64');
  assert.equal(result.mime, 'image/webp');
  assert.deepEqual(result.size, { width: 1, height: 1 });
});

test('analyzeInput notes the fixes it made', () => {
  const messy = b64(FIXTURES.png).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/(.{20})/g, '$1\n');
  const result = analyzeInput(messy);
  assert.equal(result.ok, true);
  assert.deepEqual(result.bytes, FIXTURES.png);
  assert.ok(result.notes.includes('Removed spaces and line breaks.'));
  if (b64(FIXTURES.png).endsWith('=')) assert.ok(result.notes.includes('Added the missing "=" padding.'));
  if (/[+/]/.test(b64(FIXTURES.png))) assert.ok(result.notes.includes('Converted URL-safe Base64 (- and _).'));
});

test('analyzeInput unwraps CSS and HTML snippets', () => {
  const uri = `data:image/png;base64,${b64(FIXTURES.png1x1)}`;
  for (const wrapped of [`background: url("${uri}") no-repeat;`, `<img src="${uri}" alt="">`, `{"a": "${uri}"}`]) {
    const result = analyzeInput(wrapped);
    assert.equal(result.ok, true, wrapped);
    assert.equal(result.mime, 'image/png');
    assert.ok(result.notes.includes('Took the data URI out of the surrounding code.'));
  }
});

test('analyzeInput warns when the declared type is wrong', () => {
  const result = analyzeInput(`data:image/png;base64,${b64(FIXTURES.jpeg)}`);
  assert.equal(result.ok, true);
  assert.equal(result.mime, 'image/jpeg');
  assert.equal(result.declaredMime, 'image/png');
  assert.match(result.warnings[0], /says image\/png, but the data is JPEG\. The download uses \.jpg/);
});

test('analyzeInput does not warn for MIME aliases', () => {
  const result = analyzeInput(`data:image/jpg;base64,${b64(FIXTURES.jpeg)}`);
  assert.deepEqual(result.warnings, []);
});

test('analyzeInput fills in a missing type', () => {
  const result = analyzeInput(`data:;base64,${b64(FIXTURES.bmp)}`);
  assert.equal(result.ok, true);
  assert.equal(result.mime, 'image/bmp');
  assert.ok(result.notes.includes('No type in the data URI; detected BMP.'));
});

test('analyzeInput reads URL-encoded SVG data URIs', () => {
  const result = analyzeInput("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='20'/%3E");
  assert.equal(result.ok, true);
  assert.equal(result.mime, 'image/svg+xml');
  assert.deepEqual(result.size, { width: 10, height: 20 });
  assert.ok(result.notes.includes('The data URI is URL-encoded text, not Base64.'));
});

test('analyzeInput trusts a declared image type when the bytes are unknown', () => {
  const result = analyzeInput(`data:image/png;base64,${b64(ascii('mystery bytes'))}`);
  assert.equal(result.ok, true);
  assert.equal(result.mime, 'image/png');
  assert.match(result.warnings[0], /do not match any known image format/);
});

test('analyzeInput explains failures', () => {
  assert.equal(analyzeInput('   ').error, 'Paste Base64 text or a data URI.');
  assert.match(analyzeInput('abc$def').error ?? '', /"\$" is not a Base64 character \(position 4\)/);
  assert.match(analyzeInput('data:image/png;base64').error ?? '', /no comma/);
  assert.equal(analyzeInput(b64(ascii('%PDF-1.7 rest'))).error, 'This is a PDF document, not an image.');
  assert.equal(analyzeInput(b64(ascii('just some text'))).error, 'The data decoded, but it is not a recognised image.');
  assert.equal(analyzeInput('data:image/png;base64,').error, 'There is no Base64 data.');
  assert.equal(analyzeInput('data:image/svg+xml,').error, 'The data is empty.');
  assert.equal(analyzeInput('data:image/png;base64,').ok, false);
});
