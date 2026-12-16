/**
 * Base64 encoding and decoding on raw bytes (Uint8Array).
 *
 * btoa/atob work on "binary strings" and throw on anything outside Latin-1,
 * so this module does the conversion itself. Encoding runs in chunks, which
 * keeps memory flat and avoids call stack limits on large files.
 */

const STANDARD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const URL_SAFE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Character code -> 6-bit value. Both alphabets are accepted. -1 = invalid. */
const LOOKUP = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i++) {
  LOOKUP[STANDARD.charCodeAt(i)] = i;
  LOOKUP[URL_SAFE.charCodeAt(i)] = i;
}

/** Bytes per encoding chunk. A multiple of 3, so chunks join without padding. */
const CHUNK = 3 * 32768;

const ascii = new TextDecoder();

export class Base64Error extends Error {
  /**
   * @param {string} message
   * @param {number} [position] index in the original input, when known
   */
  constructor(message, position) {
    super(message);
    this.name = 'Base64Error';
    this.position = position;
  }
}

/**
 * @param {Uint8Array} bytes
 * @param {number} start
 * @param {number} end
 * @param {string} alphabet
 * @param {boolean} pad
 */
function encodeRange(bytes, start, end, alphabet, pad) {
  const length = end - start;
  const out = new Uint8Array(Math.ceil(length / 3) * 4);
  const codes = new Uint8Array(64);
  for (let i = 0; i < 64; i++) codes[i] = alphabet.charCodeAt(i);

  let o = 0;
  let i = start;
  const full = start + length - (length % 3);
  for (; i < full; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out[o++] = codes[(n >> 18) & 63];
    out[o++] = codes[(n >> 12) & 63];
    out[o++] = codes[(n >> 6) & 63];
    out[o++] = codes[n & 63];
  }

  const rest = end - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    out[o++] = codes[(n >> 18) & 63];
    out[o++] = codes[(n >> 12) & 63];
    if (pad) {
      out[o++] = 61;
      out[o++] = 61;
    }
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out[o++] = codes[(n >> 18) & 63];
    out[o++] = codes[(n >> 12) & 63];
    out[o++] = codes[(n >> 6) & 63];
    if (pad) out[o++] = 61;
  }

  return ascii.decode(out.subarray(0, o));
}

/**
 * Inserts a line break every `width` characters (76 is the MIME width).
 *
 * @param {string} text
 * @param {number} width
 * @param {string} [eol]
 */
export function wrapLines(text, width, eol = '\n') {
  if (!width || width < 1 || text.length <= width) return text;
  const lines = [];
  for (let i = 0; i < text.length; i += width) lines.push(text.slice(i, i + width));
  return lines.join(eol);
}

/**
 * Encodes bytes as Base64.
 *
 * @param {Uint8Array | ArrayBuffer} input
 * @param {{ urlSafe?: boolean, pad?: boolean, lineLength?: number }} [options]
 *   urlSafe uses "-" and "_" (RFC 4648 section 5); pad defaults to true for
 *   the standard alphabet and false for URL-safe; lineLength wraps the
 *   output (0 = one line).
 * @returns {string}
 */
export function encodeBase64(input, options = {}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const urlSafe = Boolean(options.urlSafe);
  const pad = options.pad ?? !urlSafe;
  const alphabet = urlSafe ? URL_SAFE : STANDARD;

  const parts = [];
  for (let start = 0; start < bytes.length; start += CHUNK) {
    parts.push(encodeRange(bytes, start, Math.min(start + CHUNK, bytes.length), alphabet, pad));
  }
  const text = parts.join('');
  return options.lineLength ? wrapLines(text, options.lineLength) : text;
}

/**
 * @typedef {object} NormalizedBase64
 * @property {string} value        canonical, padded, standard-alphabet Base64
 * @property {boolean} whitespace  spaces or line breaks were removed
 * @property {boolean} urlSafe     "-" or "_" were converted
 * @property {boolean} padding     missing "=" padding was added
 */

/**
 * Cleans Base64 that was copied from somewhere: removes whitespace and line
 * breaks, accepts the URL-safe alphabet and restores missing padding.
 * Throws a Base64Error that points at the first bad character.
 *
 * @param {string} input
 * @returns {NormalizedBase64}
 */
export function normalizeBase64(input) {
  let whitespace = false;
  let urlSafe = false;
  let padCount = 0;
  let firstPad = -1;
  const chars = [];

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const code = input.charCodeAt(i);
    if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t' || ch === '\f' || ch === '\v') {
      whitespace = true;
      continue;
    }
    if (ch === '=') {
      if (firstPad === -1) firstPad = i;
      padCount++;
      continue;
    }
    if (code >= 128 || LOOKUP[code] === -1) {
      throw new Base64Error(`"${ch}" is not a Base64 character (position ${i + 1}).`, i);
    }
    if (firstPad !== -1) {
      throw new Base64Error(`Padding "=" can only appear at the end (position ${firstPad + 1}).`, firstPad);
    }
    if (ch === '-' || ch === '_') {
      urlSafe = true;
      chars.push(ch === '-' ? '+' : '/');
    } else {
      chars.push(ch);
    }
  }

  const body = chars.join('');
  if (body.length === 0) throw new Base64Error('There is no Base64 data.');
  const rest = body.length % 4;
  if (rest === 1) {
    throw new Base64Error('The Base64 data is cut short: one character too many or three too few.');
  }
  const needed = rest === 0 ? 0 : 4 - rest;
  if (padCount > needed) {
    throw new Base64Error(`There are ${padCount} "=" padding characters, but at most ${needed} fit here.`, firstPad);
  }

  return {
    value: body + '='.repeat(needed),
    whitespace,
    urlSafe,
    padding: padCount < needed,
  };
}

/**
 * Number of bytes that a canonical (padded) Base64 string decodes to.
 *
 * @param {string} value
 */
export function decodedLength(value) {
  if (!value) return 0;
  let padding = 0;
  if (value.endsWith('==')) padding = 2;
  else if (value.endsWith('=')) padding = 1;
  return (value.length / 4) * 3 - padding;
}

/**
 * Length of the Base64 text for `byteLength` bytes.
 *
 * @param {number} byteLength
 * @param {boolean} [pad]
 */
export function encodedLength(byteLength, pad = true) {
  if (pad) return Math.ceil(byteLength / 3) * 4;
  return Math.ceil((byteLength * 4) / 3);
}

/**
 * Decodes Base64 (standard or URL-safe, with or without padding and line
 * breaks) to bytes.
 *
 * @param {string} input
 * @returns {Uint8Array}
 */
export function decodeBase64(input) {
  const { value } = normalizeBase64(input);
  const out = new Uint8Array(decodedLength(value));
  let o = 0;
  for (let i = 0; i < value.length; i += 4) {
    const a = LOOKUP[value.charCodeAt(i)];
    const b = LOOKUP[value.charCodeAt(i + 1)];
    const c = value[i + 2] === '=' ? 0 : LOOKUP[value.charCodeAt(i + 2)];
    const d = value[i + 3] === '=' ? 0 : LOOKUP[value.charCodeAt(i + 3)];
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

/**
 * True when the text is plausibly Base64 (after the same cleaning that
 * decodeBase64 does).
 *
 * @param {string} input
 */
export function isBase64(input) {
  try {
    normalizeBase64(input);
    return true;
  } catch {
    return false;
  }
}
