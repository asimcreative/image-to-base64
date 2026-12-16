import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  downloadName,
  extensionForMime,
  extensionOf,
  isDisplayable,
  labelForMime,
  mimeForName,
  normalizeMime,
  sanitizeFileName,
  stripExtension,
} from '../js/lib/mime.js';

test('normalizeMime lower-cases, drops parameters and maps aliases', () => {
  assert.equal(normalizeMime('IMAGE/PNG'), 'image/png');
  assert.equal(normalizeMime('image/svg+xml; charset=utf-8'), 'image/svg+xml');
  assert.equal(normalizeMime('image/jpg'), 'image/jpeg');
  assert.equal(normalizeMime('image/pjpeg'), 'image/jpeg');
  assert.equal(normalizeMime('image/vnd.microsoft.icon'), 'image/x-icon');
  assert.equal(normalizeMime('image/x-ms-bmp'), 'image/bmp');
  assert.equal(normalizeMime('image/heif'), 'image/heic');
  assert.equal(normalizeMime(''), '');
  assert.equal(normalizeMime(null), '');
  assert.equal(normalizeMime('text/plain'), 'text/plain');
});

test('extensionForMime', () => {
  assert.equal(extensionForMime('image/png'), 'png');
  assert.equal(extensionForMime('image/jpeg'), 'jpg');
  assert.equal(extensionForMime('image/jpg'), 'jpg');
  assert.equal(extensionForMime('image/svg+xml'), 'svg');
  assert.equal(extensionForMime('image/x-icon'), 'ico');
  assert.equal(extensionForMime('image/webp'), 'webp');
  assert.equal(extensionForMime('image/avif'), 'avif');
  assert.equal(extensionForMime('image/bmp'), 'bmp');
  assert.equal(extensionForMime('image/gif'), 'gif');
  assert.equal(extensionForMime('application/pdf'), 'pdf');
  assert.equal(extensionForMime('application/octet-stream'), 'bin');
});

test('labelForMime and isDisplayable', () => {
  assert.equal(labelForMime('image/svg+xml'), 'SVG');
  assert.equal(labelForMime('image/x-icon'), 'ICO');
  assert.equal(labelForMime('application/pdf'), 'PDF');
  assert.equal(labelForMime(''), 'Unknown');
  assert.equal(isDisplayable('image/webp'), true);
  assert.equal(isDisplayable('image/heic'), false);
  assert.equal(isDisplayable('image/tiff'), false);
  assert.equal(isDisplayable('text/html'), false);
});

test('extension and name helpers', () => {
  assert.equal(extensionOf('photo.JPG'), 'jpg');
  assert.equal(extensionOf('archive.tar.gz'), 'gz');
  assert.equal(extensionOf('.hidden'), '');
  assert.equal(extensionOf('folder.v2/file'), '');
  assert.equal(extensionOf('C:\\pics\\logo.svg'), 'svg');
  assert.equal(stripExtension('logo.dark.png'), 'logo.dark');
  assert.equal(stripExtension('assets/icon.svg'), 'icon');
  assert.equal(stripExtension('README'), 'README');
  assert.equal(mimeForName('icon.ICO'), 'image/x-icon');
  assert.equal(mimeForName('pic.jfif'), 'image/jpeg');
  assert.equal(mimeForName('notes.txt'), '');
});

test('sanitizeFileName removes characters that break downloads', () => {
  assert.equal(sanitizeFileName('my:logo*?.png'), 'my-logo-.png');
  assert.equal(sanitizeFileName('../../etc/passwd'), 'etc-passwd');
  assert.equal(sanitizeFileName('  spaced   name  '), 'spaced name');
  assert.equal(sanitizeFileName('a\u0000b'), 'a-b');
  assert.equal(sanitizeFileName(''), 'image');
  assert.equal(sanitizeFileName('...', 'file'), 'file');
  assert.equal(sanitizeFileName('CON'), 'CON-file');
  assert.equal(sanitizeFileName('x'.repeat(300)).length, 120);
});

test('downloadName uses the extension of the real type', () => {
  assert.equal(downloadName('photo.png', 'image/jpeg'), 'photo.jpg');
  assert.equal(downloadName('logo', 'image/svg+xml'), 'logo.svg');
  assert.equal(downloadName('data.bin', 'image/webp'), 'data.webp');
  assert.equal(downloadName('v1.2 release', 'image/png'), 'v1.2 release.png');
  assert.equal(downloadName('', 'image/gif'), 'image.gif');
});
