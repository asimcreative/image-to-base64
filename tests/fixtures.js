/**
 * Tiny image files written as bytes, so the tests need no binary fixtures.
 *
 * PNG, GIF89a, BMP, ICO and the WebP files are complete, valid images.
 * The JPEG, AVIF and HEIC fixtures hold real headers (markers, boxes and
 * sizes in the right places) but no compressed picture data: enough for
 * type detection and dimension reading.
 */
import { crc32, deflateSync } from 'node:zlib';

/** @param {string} text */
export const ascii = (text) => Uint8Array.from(text, (ch) => ch.charCodeAt(0) & 255);

/** @param {...(Uint8Array | number[])} parts */
export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const fromBase64 = (b64) => new Uint8Array(Buffer.from(b64, 'base64'));
const u16le = (n) => [n & 255, (n >> 8) & 255];
const u32le = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const u16be = (n) => [(n >> 8) & 255, n & 255];
const u32be = (n) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];

/**
 * A valid RGBA PNG of the given size filled with one colour.
 *
 * @param {number} width
 * @param {number} height
 */
export function makePng(width, height) {
  const chunk = (type, data) => {
    const body = concat(ascii(type), data);
    return concat(u32be(data.length), body, u32be(crc32(body)));
  };
  const row = concat([0], ...Array.from({ length: width }, () => [0, 166, 125, 255]));
  const raw = concat(...Array.from({ length: height }, () => row));
  return concat(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    chunk('IHDR', concat(u32be(width), u32be(height), [8, 6, 0, 0, 0])),
    chunk('IDAT', new Uint8Array(deflateSync(raw))),
    chunk('IEND', new Uint8Array()),
  );
}

/** A valid 24-bit BMP; a negative height stores rows top-down. */
export function makeBmp(width, height) {
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixels = rowSize * Math.abs(height);
  return concat(
    ascii('BM'),
    u32le(54 + pixels),
    [0, 0, 0, 0],
    u32le(54),
    u32le(40),
    u32le(width),
    u32le(height),
    u16le(1),
    u16le(24),
    u32le(0),
    u32le(pixels),
    u32le(2835),
    u32le(2835),
    u32le(0),
    u32le(0),
    new Uint8Array(pixels).fill(200),
  );
}

const png1x1 = fromBase64('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');

/** ICO with a 32x32 entry and a 256x256 entry (stored as 0), both PNG data. */
function makeIco() {
  const header = [0, 0, 1, 0, ...u16le(2)];
  const entry = (w, h, size, offset) => [w, h, 0, 0, ...u16le(1), ...u16le(32), ...u32le(size), ...u32le(offset)];
  const first = 6 + 16 * 2;
  return concat(
    header,
    entry(32, 32, png1x1.length, first),
    entry(0, 0, png1x1.length, first + png1x1.length),
    png1x1,
    png1x1,
  );
}

/** ISO BMFF file start: ftyp box, then a meta box with an ispe property per size. */
function makeHeif(major, compatible, ...sizes) {
  const ftyp = concat(u32be(16 + 4 * compatible.length), ascii('ftyp'), ascii(major), u32be(0), ...compatible.map(ascii));
  const ispe = concat(...sizes.map(([width, height]) => concat(u32be(20), ascii('ispe'), u32be(0), u32be(width), u32be(height))));
  const ipco = concat(u32be(8 + ispe.length), ascii('ipco'), ispe);
  const iprp = concat(u32be(8 + ipco.length), ascii('iprp'), ipco);
  const meta = concat(u32be(12 + iprp.length), ascii('meta'), u32be(0), iprp);
  return concat(ftyp, meta);
}

/**
 * An APP1 segment with an EXIF orientation tag, in big-endian ("MM") or
 * little-endian ("II") TIFF byte order.
 */
function makeExif(orientation, littleEndian = false) {
  const w16 = littleEndian ? u16le : u16be;
  const w32 = littleEndian ? u32le : u32be;
  const tiff = concat(ascii(littleEndian ? 'II' : 'MM'), w16(42), w32(8), w16(1), w16(0x0112), w16(3), w32(1), w16(orientation), [0, 0], w32(0));
  return concat([0xff, 0xe1], u16be(2 + 6 + tiff.length), ascii('Exif\0\0'), tiff);
}

/** JPEG markers up to and including a baseline frame header. */
function makeJpeg(width, height, sof = 0xc0, exif = concat([0xff, 0xe1], u16be(16), ascii('Exif\0\0'), new Uint8Array(8))) {
  const app0 = concat([0xff, 0xe0], u16be(16), ascii('JFIF\0'), [1, 2, 0], u16be(72), u16be(72), [0, 0]);
  const dqt = concat([0xff, 0xdb], u16be(67), [0], new Uint8Array(64).fill(1));
  const dht = concat([0xff, 0xc4], u16be(4), [0, 0]);
  const frame = concat([0xff, sof], u16be(17), [8], u16be(height), u16be(width), [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  // 0xFF fill bytes before a marker are allowed and must be skipped.
  return concat([0xff, 0xd8], app0, exif, dqt, dht, [0xff, 0xff], frame);
}

/** VP8X (extended WebP) header for a canvas of the given size. */
function makeWebpExtended(width, height) {
  const vp8x = concat(ascii('VP8X'), u32le(10), [0x10, 0, 0, 0], u32le(width - 1).slice(0, 3), u32le(height - 1).slice(0, 3));
  return concat(ascii('RIFF'), u32le(4 + vp8x.length), ascii('WEBP'), vp8x);
}

const svgText =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16" viewBox="0 0 24 16">' +
  '<rect width="24" height="16" fill="#00a67d"/></svg>\n';

export const FIXTURES = {
  png: makePng(3, 2),
  png1x1,
  gif89a: fromBase64('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'),
  gif87a: concat(ascii('GIF87a'), u16le(5), u16le(7), [0x80, 0, 0], [0, 0, 0, 255, 255, 255], [0x3b]),
  jpeg: makeJpeg(64, 48),
  jpegProgressive: makeJpeg(1920, 1080, 0xc2),
  // A phone photo stored as 4032x3024 with "rotate 90 CW" (6) is shown as 3024x4032.
  jpegRotated: makeJpeg(4032, 3024, 0xc0, makeExif(6)),
  jpegRotatedLittleEndian: makeJpeg(4032, 3024, 0xc0, makeExif(8, true)),
  jpegMirrored: makeJpeg(4032, 3024, 0xc0, makeExif(2, true)),
  webpLossless: fromBase64('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='),
  webpLossy: fromBase64('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'),
  webpExtended: makeWebpExtended(400, 300),
  bmp: makeBmp(2, 1),
  bmpTopDown: makeBmp(3, -4),
  ico: makeIco(),
  avif: makeHeif('avif', ['mif1', 'avif', 'miaf'], [1200, 800]),
  heic: makeHeif('heic', ['mif1', 'heic'], [4032, 3024]),
  heicTiled: makeHeif('heic', ['mif1', 'heic'], [512, 512], [4032, 3024], [320, 240]),
  svg: ascii(svgText),
  svgText,
};
