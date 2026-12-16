import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ftypBrands, looksLikeSvg, sniffMime } from '../js/lib/sniff.js';
import { FIXTURES, ascii, concat } from './fixtures.js';

const typeOf = (bytes) => sniffMime(bytes)?.mime ?? null;

test('recognises every supported image format from real file bytes', () => {
  assert.equal(typeOf(FIXTURES.png), 'image/png');
  assert.equal(typeOf(FIXTURES.gif89a), 'image/gif');
  assert.equal(typeOf(FIXTURES.gif87a), 'image/gif');
  assert.equal(typeOf(FIXTURES.jpeg), 'image/jpeg');
  assert.equal(typeOf(FIXTURES.webpLossless), 'image/webp');
  assert.equal(typeOf(FIXTURES.webpLossy), 'image/webp');
  assert.equal(typeOf(FIXTURES.webpExtended), 'image/webp');
  assert.equal(typeOf(FIXTURES.bmp), 'image/bmp');
  assert.equal(typeOf(FIXTURES.ico), 'image/x-icon');
  assert.equal(typeOf(FIXTURES.avif), 'image/avif');
  assert.equal(typeOf(FIXTURES.heic), 'image/heic');
  assert.equal(typeOf(FIXTURES.svg), 'image/svg+xml');
});

test('returns extension, label and image flag', () => {
  assert.deepEqual(sniffMime(FIXTURES.jpeg), { mime: 'image/jpeg', ext: 'jpg', label: 'JPEG', image: true });
  assert.deepEqual(sniffMime(FIXTURES.svg), { mime: 'image/svg+xml', ext: 'svg', label: 'SVG', image: true });
  const cursor = Uint8Array.from([0, 0, 2, 0, 1, 0, ...new Array(16).fill(0)]);
  assert.deepEqual(sniffMime(cursor), { mime: 'image/x-icon', ext: 'cur', label: 'Cursor', image: true });
});

test('recognises TIFF and JPEG XL', () => {
  assert.equal(typeOf(Uint8Array.from([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0])), 'image/tiff');
  assert.equal(typeOf(Uint8Array.from([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8])), 'image/tiff');
  assert.equal(typeOf(Uint8Array.from([0xff, 0x0a, 0xfa, 0x7f])), 'image/jxl');
});

test('flags common non-image files', () => {
  const pdf = sniffMime(ascii('%PDF-1.7\n%âãÏÓ\n'));
  assert.deepEqual(pdf, { mime: 'application/pdf', ext: 'pdf', label: 'PDF document', image: false });
  assert.equal(sniffMime(Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 20, 0]))?.image, false);
  assert.equal(sniffMime(Uint8Array.from([0x1f, 0x8b, 8, 0]))?.mime, 'application/gzip');
  const mp4 = concat([0, 0, 0, 24], ascii('ftypisom'), [0, 0, 2, 0], ascii('isomiso2'));
  assert.deepEqual(sniffMime(mp4), { mime: 'video/mp4', ext: 'mp4', label: 'MP4 video', image: false });
});

test('returns null for unknown or empty data', () => {
  assert.equal(sniffMime(new Uint8Array()), null);
  assert.equal(sniffMime(ascii('hello world')), null);
  assert.equal(sniffMime(ascii('<html><body></body></html>')), null);
  assert.equal(sniffMime(Uint8Array.from([0xff, 0xd8])), null, 'two bytes are not enough for JPEG');
  assert.equal(sniffMime(ascii('RIFF\0\0\0\0WAVEfmt ')), null, 'WAV is RIFF but not WebP');
  assert.equal(sniffMime(ascii('BMxxxxxxxxxxxxxxxxxxxx')), null, '"BM" text is not a bitmap');
  assert.equal(sniffMime(Uint8Array.from([0, 0, 1, 0, 0, 0])), null, 'icon with zero images');
});

test('looksLikeSvg handles BOM, XML declaration, comments and doctype', () => {
  assert.equal(looksLikeSvg(ascii('<svg xmlns="http://www.w3.org/2000/svg"/>')), true);
  assert.equal(looksLikeSvg(ascii('\n  <svg>')), true);
  assert.equal(looksLikeSvg(concat([0xef, 0xbb, 0xbf], ascii('<svg></svg>'))), true);
  assert.equal(
    looksLikeSvg(ascii('<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<!-- Created with Inkscape -->\n<svg width="10"></svg>')),
    true,
  );
  assert.equal(
    looksLikeSvg(
      ascii(
        '<?xml version="1.0"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg/>',
      ),
    ),
    true,
  );
  assert.equal(looksLikeSvg(ascii('<!DOCTYPE svg [ <!ENTITY a "b"> ]>\n<svg/>')), true);
  assert.equal(looksLikeSvg(ascii('<svg:svg xmlns:svg="http://www.w3.org/2000/svg"/>')), true);
  assert.equal(looksLikeSvg(ascii('<svgfoo/>')), false);
  assert.equal(looksLikeSvg(ascii('<?xml version="1.0"?><rss></rss>')), false);
  assert.equal(looksLikeSvg(ascii('<!-- never closed <svg>')), false);
  assert.equal(looksLikeSvg(ascii('text before <svg></svg>')), false);
});

test('ftypBrands lists major and compatible brands', () => {
  assert.deepEqual(ftypBrands(FIXTURES.avif), ['avif', 'mif1', 'avif', 'miaf']);
  assert.equal(ftypBrands(FIXTURES.png), null);
});

test('AVIF wins over HEIF when both brands are listed', () => {
  const mif1Avif = concat([0, 0, 0, 24], ascii('ftypmif1'), [0, 0, 0, 0], ascii('mif1avif'));
  assert.equal(typeOf(mif1Avif), 'image/avif');
  const mif1Only = concat([0, 0, 0, 20], ascii('ftypmif1'), [0, 0, 0, 0], ascii('mif1'));
  assert.equal(typeOf(mif1Only), 'image/heic');
});
