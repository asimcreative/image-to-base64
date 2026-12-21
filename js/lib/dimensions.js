/**
 * Reads the pixel size of an image from its header, without decoding it.
 * Used for width/height attributes and as a fallback when the browser
 * cannot show the format (HEIC, TIFF).
 */

/** @typedef {{ width: number, height: number }} Size */

/** @param {Uint8Array} b @param {number} o */
const u16be = (b, o) => (b[o] << 8) | b[o + 1];
/** @param {Uint8Array} b @param {number} o */
const u16le = (b, o) => b[o] | (b[o + 1] << 8);
/** @param {Uint8Array} b @param {number} o */
const u24le = (b, o) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
/** @param {Uint8Array} b @param {number} o */
const u32be = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
/** @param {Uint8Array} b @param {number} o */
const i32le = (b, o) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24);

/** @param {number} width @param {number} height @returns {Size | null} */
const size = (width, height) => (width > 0 && height > 0 ? { width, height } : null);

/** @param {Uint8Array} b */
function png(b) {
  if (b.length < 24) return null;
  return size(u32be(b, 16), u32be(b, 20));
}

/** @param {Uint8Array} b */
function gif(b) {
  if (b.length < 10) return null;
  return size(u16le(b, 6), u16le(b, 8));
}

/** @param {Uint8Array} b */
function bmp(b) {
  if (b.length < 26) return null;
  const dib = b[14] | (b[15] << 8);
  if (dib === 12) return size(u16le(b, 18), u16le(b, 20));
  return size(Math.abs(i32le(b, 18)), Math.abs(i32le(b, 22)));
}

/** @param {Uint8Array} b */
function ico(b) {
  const count = u16le(b, 4);
  let best = null;
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 16;
    if (o + 16 > b.length) break;
    const width = b[o] || 256;
    const height = b[o + 1] || 256;
    if (!best || width * height > best.width * best.height) best = { width, height };
  }
  return best;
}

/**
 * EXIF orientation (1-8) from an APP1 segment body that starts at `start`
 * with "Exif\0\0". Returns 1 (as stored) when there is no readable tag.
 *
 * @param {Uint8Array} b
 * @param {number} start
 * @param {number} end
 */
function exifOrientation(b, start, end) {
  const t = start + 6; // TIFF header after "Exif\0\0"
  if (t + 8 > end || String.fromCharCode(b[start], b[start + 1], b[start + 2], b[start + 3]) !== 'Exif' || b[start + 4] || b[start + 5]) return 1;
  const little = b[t] === 0x49 && b[t + 1] === 0x49;
  if (!little && !(b[t] === 0x4d && b[t + 1] === 0x4d)) return 1;
  const r16 = (/** @type {number} */ o) => (little ? u16le(b, o) : u16be(b, o));
  const r32 = (/** @type {number} */ o) => (little ? (u16le(b, o) | (u16le(b, o + 2) << 16)) >>> 0 : u32be(b, o));
  if (r16(t + 2) !== 42) return 1;
  const ifd = t + r32(t + 4);
  if (ifd + 2 > end) return 1;
  const count = r16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) break;
    if (r16(entry) === 0x0112) {
      const value = r16(entry + 8);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

/**
 * JPEG size as browsers display it: photos from phones are often stored
 * sideways with an EXIF orientation of 5 to 8, and browsers rotate them, so
 * width and height are swapped for those.
 *
 * @param {Uint8Array} b
 */
function jpeg(b) {
  let orientation = 1;
  let o = 2;
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff) return null;
    const marker = b[o + 1];
    if (marker === 0xff) {
      o++; // fill byte
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      o += 2; // markers without a length
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null; // end of image or start of scan
    const length = u16be(b, o + 2);
    if (marker === 0xe1 && orientation === 1) orientation = exifOrientation(b, o + 4, Math.min(o + 2 + length, b.length));
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      if (o + 9 > b.length) return null;
      const stored = size(u16be(b, o + 7), u16be(b, o + 5));
      return stored && orientation >= 5 ? { width: stored.height, height: stored.width } : stored;
    }
    if (length < 2) return null;
    o += 2 + length;
  }
  return null;
}

/** @param {Uint8Array} b */
function webp(b) {
  if (b.length < 30) return null;
  const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
  if (chunk === 'VP8 ') {
    return size(u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff);
  }
  if (chunk === 'VP8L') {
    if (b[20] !== 0x2f) return null;
    const b1 = b[21];
    const b2 = b[22];
    const b3 = b[23];
    const b4 = b[24];
    return size(1 + (((b2 & 0x3f) << 8) | b1), 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6)));
  }
  if (chunk === 'VP8X') {
    return size(1 + u24le(b, 24), 1 + u24le(b, 27));
  }
  return null;
}

/**
 * AVIF and HEIC: the largest "ispe" (image spatial extents) property. A file
 * lists one per item, and phones store a photo as a grid of 512 x 512 tiles
 * plus a thumbnail, so the first one is often a tile.
 *
 * @param {Uint8Array} b
 */
function heif(b) {
  /** @type {Size | null} */
  let best = null;
  const end = Math.min(b.length - 16, 1 << 20);
  for (let i = 4; i <= end; i++) {
    if (b[i] === 0x69 && b[i + 1] === 0x73 && b[i + 2] === 0x70 && b[i + 3] === 0x65) {
      const found = size(u32be(b, i + 8), u32be(b, i + 12));
      if (found && (!best || found.width * found.height > best.width * best.height)) best = found;
      i += 15;
    }
  }
  return best;
}

/**
 * Parses an SVG length. Only unitless and px values give a pixel size.
 *
 * @param {string | undefined} value
 */
function svgLength(value) {
  if (!value) return null;
  const match = /^\s*([0-9]*\.?[0-9]+(?:e[+-]?\d+)?)\s*(px)?\s*$/i.exec(value);
  return match ? Number(match[1]) : null;
}

/**
 * Size of an SVG from the root element's width/height, or its viewBox.
 *
 * @param {string} text
 * @returns {Size & { fromViewBox?: boolean } | null}
 */
export function svgSize(text) {
  const tag = /<(?:[A-Za-z_][\w.-]*:)?svg\b([^>]*)>/.exec(text);
  if (!tag) return null;
  /** @type {Record<string, string>} */
  const attrs = {};
  for (const m of tag[1].matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    attrs[m[1]] = m[3] ?? m[4];
  }

  let width = svgLength(attrs.width);
  let height = svgLength(attrs.height);
  const box = (attrs.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  const hasBox = box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0;

  if (width && height) return { width: round(width), height: round(height) };
  if (hasBox) {
    const ratio = box[2] / box[3];
    if (width) return { width: round(width), height: round(width / ratio) };
    if (height) return { width: round(height * ratio), height: round(height) };
    return { width: round(box[2]), height: round(box[3]), fromViewBox: true };
  }
  return null;
}

/** @param {number} n */
const round = (n) => Math.round(n * 100) / 100;

const utf8 = new TextDecoder();

/**
 * Reads the image size from the file header.
 *
 * @param {Uint8Array} bytes
 * @param {string} mime canonical MIME type (from sniffMime)
 * @returns {Size | null}
 */
export function readDimensions(bytes, mime) {
  try {
    switch (mime) {
      case 'image/png':
      case 'image/apng':
        return png(bytes);
      case 'image/gif':
        return gif(bytes);
      case 'image/bmp':
        return bmp(bytes);
      case 'image/x-icon':
        return ico(bytes);
      case 'image/jpeg':
        return jpeg(bytes);
      case 'image/webp':
        return webp(bytes);
      case 'image/avif':
      case 'image/heic':
        return heif(bytes);
      case 'image/svg+xml': {
        const found = svgSize(utf8.decode(bytes.subarray(0, 65536)));
        return found ? { width: found.width, height: found.height } : null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}
