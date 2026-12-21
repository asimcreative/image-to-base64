import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readDimensions, svgSize } from '../js/lib/dimensions.js';
import { sniffMime } from '../js/lib/sniff.js';
import { FIXTURES, ascii } from './fixtures.js';

const dims = (bytes) => readDimensions(bytes, sniffMime(bytes)?.mime ?? '');

test('reads the size of each format from its header', () => {
  assert.deepEqual(dims(FIXTURES.png), { width: 3, height: 2 });
  assert.deepEqual(dims(FIXTURES.png1x1), { width: 1, height: 1 });
  assert.deepEqual(dims(FIXTURES.gif89a), { width: 1, height: 1 });
  assert.deepEqual(dims(FIXTURES.gif87a), { width: 5, height: 7 });
  assert.deepEqual(dims(FIXTURES.jpeg), { width: 64, height: 48 });
  assert.deepEqual(dims(FIXTURES.jpegProgressive), { width: 1920, height: 1080 });
  assert.deepEqual(dims(FIXTURES.webpLossless), { width: 1, height: 1 });
  assert.deepEqual(dims(FIXTURES.webpLossy), { width: 1, height: 1 });
  assert.deepEqual(dims(FIXTURES.webpExtended), { width: 400, height: 300 });
  assert.deepEqual(dims(FIXTURES.bmp), { width: 2, height: 1 });
  assert.deepEqual(dims(FIXTURES.bmpTopDown), { width: 3, height: 4 });
  assert.deepEqual(dims(FIXTURES.ico), { width: 256, height: 256 });
  assert.deepEqual(dims(FIXTURES.avif), { width: 1200, height: 800 });
  assert.deepEqual(dims(FIXTURES.heic), { width: 4032, height: 3024 });
  assert.deepEqual(dims(FIXTURES.svg), { width: 24, height: 16 });
});

test('a tiled HEIC reports the whole image, not one tile or the thumbnail', () => {
  assert.deepEqual(dims(FIXTURES.heicTiled), { width: 4032, height: 3024 });
});

test('JPEG sizes follow the EXIF orientation, as browsers display them', () => {
  assert.deepEqual(dims(FIXTURES.jpegRotated), { width: 3024, height: 4032 });
  assert.deepEqual(dims(FIXTURES.jpegRotatedLittleEndian), { width: 3024, height: 4032 });
  assert.deepEqual(dims(FIXTURES.jpegMirrored), { width: 4032, height: 3024 }, 'a mirror without rotation keeps the size');
});

test('VP8L sizes use all 14 bits', () => {
  const webp = Uint8Array.from(FIXTURES.webpLossless);
  // width 1000 -> 999 = 0x3E7, height 600 -> 599 = 0x257
  const w = 999;
  const h = 599;
  webp[21] = w & 0xff;
  webp[22] = ((w >> 8) & 0x3f) | ((h & 0x3) << 6);
  webp[23] = (h >> 2) & 0xff;
  webp[24] = (webp[24] & 0xf0) | ((h >> 10) & 0x0f);
  assert.deepEqual(readDimensions(webp, 'image/webp'), { width: 1000, height: 600 });
});

test('returns null for truncated or unknown data', () => {
  assert.equal(readDimensions(FIXTURES.png.subarray(0, 20), 'image/png'), null);
  assert.equal(readDimensions(FIXTURES.jpeg.subarray(0, 30), 'image/jpeg'), null);
  assert.equal(readDimensions(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 2]), 'image/jpeg'), null);
  assert.equal(readDimensions(new Uint8Array(40), 'image/webp'), null);
  assert.equal(readDimensions(FIXTURES.png, 'image/tiff'), null);
  assert.equal(readDimensions(new Uint8Array(), 'image/gif'), null);
});

test('svgSize prefers width and height, then the viewBox', () => {
  assert.deepEqual(svgSize('<svg width="100" height="50">'), { width: 100, height: 50 });
  assert.deepEqual(svgSize("<svg width='32px' height='32px'>"), { width: 32, height: 32 });
  assert.deepEqual(svgSize('<svg viewBox="0 0 48 24">'), { width: 48, height: 24, fromViewBox: true });
  assert.deepEqual(svgSize('<svg viewBox="0,0,10.5,5">'), { width: 10.5, height: 5, fromViewBox: true });
  assert.deepEqual(svgSize('<svg width="96" viewBox="0 0 48 24">'), { width: 96, height: 48 });
  assert.deepEqual(svgSize('<svg height="12" viewBox="0 0 48 24">'), { width: 24, height: 12 });
  assert.deepEqual(svgSize('<svg width="100%" height="100%" viewBox="0 0 20 10">'), { width: 20, height: 10, fromViewBox: true });
  assert.deepEqual(svgSize('<svg\n  xmlns="http://www.w3.org/2000/svg"\n  width="1e2" height="2.5E1">'), { width: 100, height: 25 });
  assert.equal(svgSize('<svg width="10em" height="5em">'), null);
  assert.equal(svgSize('<svg>'), null);
  assert.equal(svgSize('<html>'), null);
});

test('svg sizes come from the root element after an XML declaration', () => {
  const text = '<?xml version="1.0"?>\n<!-- logo -->\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"></svg>';
  assert.deepEqual(readDimensions(ascii(text), 'image/svg+xml'), { width: 64, height: 64 });
});
