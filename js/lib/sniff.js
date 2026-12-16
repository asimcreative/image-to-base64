/**
 * Detects a file's real type from its first bytes ("magic numbers"), so a
 * mislabelled data URI or a file without an extension still gets the right
 * MIME type and download extension.
 */

/**
 * @typedef {object} Sniffed
 * @property {string} mime   canonical MIME type
 * @property {string} ext    preferred extension
 * @property {string} label  human name
 * @property {boolean} image true for image formats
 */

/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @param {number[]} signature
 */
function startsWith(bytes, offset, signature) {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @param {number} length
 */
function asciiAt(bytes, offset, length) {
  if (bytes.length < offset + length) return '';
  let s = '';
  for (let i = offset; i < offset + length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

/** @param {Uint8Array} bytes @param {number} offset */
function u32be(bytes, offset) {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

/** @param {Uint8Array} bytes @param {number} offset */
function u32le(bytes, offset) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

/** @param {string} mime @param {string} ext @param {string} label @param {boolean} [image] */
const result = (mime, ext, label, image = true) => ({ mime, ext, label, image });

const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1', 'mif2']);

/**
 * Reads the brands of an ISO base media "ftyp" box (AVIF, HEIC, MP4).
 *
 * @param {Uint8Array} bytes
 * @returns {string[] | null} major brand first, then compatible brands
 */
export function ftypBrands(bytes) {
  if (asciiAt(bytes, 4, 4) !== 'ftyp') return null;
  const size = u32be(bytes, 0);
  const end = Math.min(size >= 16 ? size : bytes.length, bytes.length, 256);
  const brands = [asciiAt(bytes, 8, 4)];
  for (let i = 16; i + 4 <= end; i += 4) brands.push(asciiAt(bytes, i, 4));
  return brands;
}

const UTF8 = new TextDecoder('utf-8', { fatal: false });

/**
 * True when the bytes look like an SVG document: optional BOM, XML
 * declaration, comments and doctype, then an <svg> root element.
 *
 * @param {Uint8Array} bytes
 */
export function looksLikeSvg(bytes) {
  let start = 0;
  if (startsWith(bytes, 0, [0xef, 0xbb, 0xbf])) start = 3;
  const head = UTF8.decode(bytes.subarray(start, Math.min(bytes.length, start + 8192)));
  let rest = head.replace(/^\s+/, '');

  for (let guard = 0; guard < 50; guard++) {
    if (rest.startsWith('<?')) {
      const end = rest.indexOf('?>');
      if (end === -1) return false;
      rest = rest.slice(end + 2).replace(/^\s+/, '');
    } else if (rest.startsWith('<!--')) {
      const end = rest.indexOf('-->');
      if (end === -1) return false;
      rest = rest.slice(end + 3).replace(/^\s+/, '');
    } else if (/^<!doctype/i.test(rest)) {
      // A doctype can hold an internal subset in [...].
      const bracket = rest.indexOf('[');
      const close = rest.indexOf('>');
      if (close === -1) return false;
      if (bracket !== -1 && bracket < close) {
        const end = rest.indexOf(']>', bracket);
        if (end === -1) return false;
        rest = rest.slice(end + 2).replace(/^\s+/, '');
      } else {
        rest = rest.slice(close + 1).replace(/^\s+/, '');
      }
    } else {
      break;
    }
  }

  return /^<svg[\s>/]/.test(rest) || /^<[A-Za-z_][\w.-]*:svg[\s>/]/.test(rest);
}

/**
 * Identifies the file type from its leading bytes.
 *
 * @param {Uint8Array} bytes
 * @returns {Sniffed | null} null when the type is not recognised
 */
export function sniffMime(bytes) {
  if (!bytes || bytes.length === 0) return null;

  if (startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return result('image/png', 'png', 'PNG');
  }
  if (startsWith(bytes, 0, [0xff, 0xd8, 0xff])) {
    return result('image/jpeg', 'jpg', 'JPEG');
  }
  const six = asciiAt(bytes, 0, 6);
  if (six === 'GIF87a' || six === 'GIF89a') {
    return result('image/gif', 'gif', 'GIF');
  }
  if (asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP') {
    return result('image/webp', 'webp', 'WebP');
  }
  if (asciiAt(bytes, 0, 2) === 'BM' && bytes.length >= 18) {
    const dib = u32le(bytes, 14);
    if ([12, 16, 40, 52, 56, 64, 108, 124].includes(dib)) return result('image/bmp', 'bmp', 'BMP');
  }
  if (bytes.length >= 6 && bytes[0] === 0 && bytes[1] === 0 && (bytes[2] === 1 || bytes[2] === 2) && bytes[3] === 0) {
    const count = bytes[4] | (bytes[5] << 8);
    if (count > 0 && bytes.length >= 6 + 16 * Math.min(count, 1)) {
      return bytes[2] === 1 ? result('image/x-icon', 'ico', 'ICO') : result('image/x-icon', 'cur', 'Cursor');
    }
  }

  const brands = ftypBrands(bytes);
  if (brands) {
    if (brands.includes('avif') || brands.includes('avis')) return result('image/avif', 'avif', 'AVIF');
    if (brands.some((brand) => HEIF_BRANDS.has(brand))) return result('image/heic', 'heic', 'HEIC');
    return result('video/mp4', 'mp4', 'MP4 video', false);
  }

  if (startsWith(bytes, 0, [0x49, 0x49, 0x2a, 0x00]) || startsWith(bytes, 0, [0x4d, 0x4d, 0x00, 0x2a])) {
    return result('image/tiff', 'tif', 'TIFF');
  }
  if (
    startsWith(bytes, 0, [0xff, 0x0a]) ||
    startsWith(bytes, 0, [0x00, 0x00, 0x00, 0x0c, 0x4a, 0x58, 0x4c, 0x20, 0x0d, 0x0a, 0x87, 0x0a])
  ) {
    return result('image/jxl', 'jxl', 'JPEG XL');
  }

  // Common non-image files, recognised so the error message can say what they are.
  if (asciiAt(bytes, 0, 5) === '%PDF-') return result('application/pdf', 'pdf', 'PDF document', false);
  if (startsWith(bytes, 0, [0x50, 0x4b, 0x03, 0x04])) return result('application/zip', 'zip', 'ZIP archive', false);
  if (startsWith(bytes, 0, [0x1f, 0x8b])) return result('application/gzip', 'gz', 'gzip archive', false);

  if (looksLikeSvg(bytes)) return result('image/svg+xml', 'svg', 'SVG');

  return null;
}
