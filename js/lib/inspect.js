/**
 * Checks for both directions: a file about to be encoded, and pasted text
 * about to be decoded. Pure functions; the UI only shows the results.
 */
import { Base64Error, normalizeBase64, decodeBase64 } from './base64.js';
import { DataUriError, extractCandidate, parseDataUri } from './data-uri.js';
import { readDimensions } from './dimensions.js';
import { IMAGE_TYPES, labelForMime, mimeForName, normalizeMime } from './mime.js';
import { sniffMime } from './sniff.js';

/** Largest file the page will encode or decode (keeps the tab responsive). */
export const MAX_BYTES = 50 * 1024 * 1024;

/**
 * @typedef {object} FileCheck
 * @property {boolean} ok
 * @property {string} mime       the type to use in the data URI
 * @property {string} label
 * @property {{ width: number, height: number } | null} size
 * @property {string[]} warnings
 * @property {string} [error]
 */

/**
 * Decides the MIME type of a file to encode. The bytes win over the file
 * name and the browser's guess, which are often wrong or missing.
 *
 * @param {{ name: string, type?: string, bytes: Uint8Array }} file
 * @returns {FileCheck}
 */
export function inspectFile(file) {
  /** @type {string[]} */
  const warnings = [];
  const fail = (error) => ({ ok: false, mime: '', label: '', size: null, warnings, error });

  if (file.bytes.length === 0) return fail('The file is empty.');
  if (file.bytes.length > MAX_BYTES) return fail('The file is larger than 50 MB, too big to inline.');

  const sniffed = sniffMime(file.bytes);
  const claimed = normalizeMime(file.type) || mimeForName(file.name);

  if (sniffed && !sniffed.image) return fail(`This is a ${sniffed.label}, not an image.`);

  let mime = sniffed?.mime ?? '';
  if (!mime) {
    if (claimed && IMAGE_TYPES[claimed]) {
      mime = claimed;
      warnings.push(`The file content was not recognised; using ${labelForMime(claimed)} from the file name.`);
    } else {
      return fail('This does not look like an image (no known image signature).');
    }
  } else if (claimed && claimed !== mime && IMAGE_TYPES[claimed]) {
    warnings.push(`The file is named as ${labelForMime(claimed)} but is really ${labelForMime(mime)}; the data URI uses ${mime}.`);
  }

  if (file.bytes.length > 1024 * 1024) {
    warnings.push('Over 1 MB: a data URI this big slows down pages and editors.');
  }

  return { ok: true, mime, label: labelForMime(mime), size: readDimensions(file.bytes, mime), warnings };
}

/**
 * @typedef {object} DecodeResult
 * @property {boolean} ok
 * @property {Uint8Array | null} bytes
 * @property {string} mime          detected type ('' if unknown)
 * @property {string} declaredMime  type named in the data URI ('' if none)
 * @property {string} label
 * @property {string} source        'data-uri' | 'base64'
 * @property {{ width: number, height: number } | null} size
 * @property {string[]} notes       harmless fixes that were applied
 * @property {string[]} warnings
 * @property {string} [error]
 */

/**
 * Decodes pasted Base64 or a data URI (also inside url(), src="" or JSON)
 * and identifies the image.
 *
 * @param {string} input
 * @returns {DecodeResult}
 */
export function analyzeInput(input) {
  /** @type {DecodeResult} */
  const result = {
    ok: false,
    bytes: null,
    mime: '',
    declaredMime: '',
    label: '',
    source: 'base64',
    size: null,
    notes: [],
    warnings: [],
  };

  const raw = String(input ?? '');
  if (!raw.trim()) return { ...result, error: 'Paste Base64 text or a data URI.' };
  if (raw.length > MAX_BYTES * 1.4) return { ...result, error: 'The text is too long (over 50 MB of data).' };

  const candidate = extractCandidate(raw);
  if (candidate !== raw.trim()) result.notes.push('Took the data URI out of the surrounding code.');

  try {
    if (/^data:/i.test(candidate)) {
      result.source = 'data-uri';
      const parsed = parseDataUri(candidate);
      result.declaredMime = normalizeMime(parsed.mime);
      result.bytes = parsed.bytes;
      if (!parsed.base64) result.notes.push('The data URI is URL-encoded text, not Base64.');
      else noteFixes(parsed.payload, result.notes);
    } else {
      noteFixes(candidate, result.notes);
      result.bytes = decodeBase64(candidate);
    }
  } catch (error) {
    if (error instanceof Base64Error || error instanceof DataUriError) {
      return { ...result, error: error.message };
    }
    throw error;
  }

  if (!result.bytes || result.bytes.length === 0) return { ...result, bytes: null, error: 'The data is empty.' };

  const sniffed = sniffMime(result.bytes);
  if (sniffed && !sniffed.image) {
    return { ...result, mime: sniffed.mime, label: sniffed.label, error: `This is a ${sniffed.label}, not an image.` };
  }

  if (!sniffed) {
    if (result.declaredMime.startsWith('image/') && IMAGE_TYPES[result.declaredMime]) {
      result.mime = result.declaredMime;
      result.warnings.push(`The bytes do not match any known image format; trusting the declared ${result.declaredMime}.`);
    } else {
      return { ...result, error: 'The data decoded, but it is not a recognised image.' };
    }
  } else {
    result.mime = sniffed.mime;
    if (result.declaredMime && result.declaredMime !== sniffed.mime) {
      result.warnings.push(
        `The data URI says ${result.declaredMime}, but the data is ${sniffed.label}. ` +
          `The download uses .${sniffed.ext} and the fixed data URI uses ${sniffed.mime}.`,
      );
    } else if (result.source === 'data-uri' && !result.declaredMime) {
      result.notes.push(`No type in the data URI; detected ${sniffed.label}.`);
    }
  }

  result.label = labelForMime(result.mime);
  result.size = readDimensions(result.bytes, result.mime);
  result.ok = true;
  return result;
}

/**
 * @param {string} text
 * @param {string[]} notes
 */
function noteFixes(text, notes) {
  let fixed;
  try {
    fixed = normalizeBase64(/%[0-9a-f]{2}/i.test(text) ? safeDecode(text) : text);
  } catch {
    return; // decodeBase64 reports the error itself
  }
  if (fixed.whitespace) notes.push('Removed spaces and line breaks.');
  if (fixed.urlSafe) notes.push('Converted URL-safe Base64 (- and _).');
  if (fixed.padding) notes.push('Added the missing "=" padding.');
}

/** @param {string} text */
function safeDecode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
