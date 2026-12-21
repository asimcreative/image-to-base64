/**
 * Parsing and building data URIs (RFC 2397):
 *   data:[<mediatype>][;<param>=<value>]*[;base64],<data>
 */
import { decodeBase64, encodeBase64 } from './base64.js';

const utf8 = new TextEncoder();
const HEX = /^[0-9a-f]{2}$/i;

export class DataUriError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = 'DataUriError';
  }
}

/**
 * Turns percent-encoded text into bytes. Characters that are not escaped
 * are taken as UTF-8; a "%" not followed by two hex digits stays as is.
 *
 * @param {string} text
 * @returns {Uint8Array}
 */
export function percentDecode(text) {
  const out = [];
  let plain = '';
  const flush = () => {
    if (plain) {
      for (const byte of utf8.encode(plain)) out.push(byte);
      plain = '';
    }
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '%' && HEX.test(text.slice(i + 1, i + 3))) {
      flush();
      out.push(parseInt(text.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      plain += ch;
    }
  }
  flush();
  return Uint8Array.from(out);
}

/**
 * @typedef {object} ParsedDataUri
 * @property {string} mime           lower-case media type ('' when left out)
 * @property {Record<string, string>} params  e.g. { charset: 'utf-8' }
 * @property {boolean} base64        true when the ";base64" flag is set
 * @property {string} payload        the text after the first comma
 * @property {Uint8Array} bytes      the decoded data
 */

/**
 * True when the text starts like a data URI.
 *
 * @param {string} text
 */
export function isDataUri(text) {
  return /^\s*data:[^,]*,/i.test(text);
}

/**
 * Parses a data URI and decodes its data. Base64 payloads may contain line
 * breaks, URL-safe characters or percent escapes (%2B, %2F, %3D).
 *
 * @param {string} text
 * @returns {ParsedDataUri}
 */
export function parseDataUri(text) {
  const value = String(text).trim();
  if (!/^data:/i.test(value)) throw new DataUriError('A data URI starts with "data:".');
  const comma = value.indexOf(',');
  if (comma === -1) throw new DataUriError('This data URI has no comma before the data.');

  const header = value.slice(5, comma);
  const payload = value.slice(comma + 1);
  const parts = header.split(';').map((part) => part.trim());

  let base64 = false;
  if (parts.length > 1 && parts[parts.length - 1].toLowerCase() === 'base64') {
    base64 = true;
    parts.pop();
  }

  const mime = (parts.shift() ?? '').toLowerCase();
  if (mime && !/^[\w.+-]+\/[\w.+-]+$/.test(mime)) {
    throw new DataUriError(`"${mime}" is not a valid media type.`);
  }

  /** @type {Record<string, string>} */
  const params = {};
  for (const part of parts) {
    if (!part) continue;
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim().toLowerCase();
    let val = part.slice(eq + 1).trim();
    if (val.length >= 2 && val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    if (key) params[key] = val;
  }

  let bytes;
  if (base64) {
    const cleaned = /%[0-9a-f]{2}/i.test(payload) ? decodeURIComponentSafe(payload) : payload;
    bytes = decodeBase64(cleaned);
  } else {
    bytes = percentDecode(payload);
  }

  return { mime, params, base64, payload, bytes };
}

/** @param {string} text */
function decodeURIComponentSafe(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Builds a Base64 data URI.
 *
 * @param {string} mime
 * @param {Uint8Array | string} data bytes, or Base64 text that is already encoded
 * @param {Record<string, string>} [params]
 */
export function buildDataUri(mime, data, params = {}) {
  const b64 = typeof data === 'string' ? data : encodeBase64(data);
  const extra = Object.entries(params)
    .map(([key, val]) => `;${key}=${val}`)
    .join('');
  return `data:${mime}${extra};base64,${b64}`;
}

/**
 * Builds a compact, URL-encoded (not Base64) data URI for SVG markup. It is
 * usually smaller than Base64 and still readable. Whitespace runs are
 * collapsed, double quotes become single quotes when the markup has none,
 * and only the characters that break CSS url() or HTML attributes are
 * escaped.
 *
 * @param {string} svg
 */
export function svgToDataUri(svg) {
  let text = String(svg)
    .replace(/^﻿/, '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><');
  const swapQuotes = !text.includes("'");
  if (swapQuotes) text = text.replace(/"/g, "'");

  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 126) {
      out += encodeURIComponent(ch);
    } else if ('%#<>"{}|\\^`[]'.includes(ch)) {
      out += '%' + code.toString(16).toUpperCase().padStart(2, '0');
    } else {
      out += ch;
    }
  }
  return `data:image/svg+xml,${out}`;
}

/**
 * Pulls a data URI or Base64 text out of a pasted snippet such as
 * url("data:..."), src="data:...", a JSON string or a Markdown image.
 * Text that is not wrapped is returned trimmed.
 *
 * @param {string} input
 */
export function extractCandidate(input) {
  // JSON may escape slashes (PHP's json_encode() does): data:image\/png;base64,...
  const text = String(input).trim().replace(/\\\//g, '/');
  if (/^data:/i.test(text)) return stripTrailingWrapper(text);

  const at = text.search(/data:/i);
  if (at === -1) return text.replace(/^["'`]+|["'`,;]+$/g, '').trim();

  const before = text[at - 1];
  const rest = text.slice(at);
  if (before === '"' || before === "'" || before === '`') {
    const end = rest.indexOf(before);
    return end === -1 ? rest : rest.slice(0, end);
  }
  if (before === '(') {
    const end = closingBracket(rest);
    return end === -1 ? rest : rest.slice(0, end);
  }
  if (before === '<') {
    const end = rest.indexOf('>');
    return end === -1 ? rest : rest.slice(0, end);
  }
  const space = rest.search(/[\s"'<>]/);
  return space === -1 ? rest : rest.slice(0, space);
}

/**
 * Index of the ")" that closes a bracket opened just before the text, so
 * pairs inside an URL-encoded SVG such as rotate(45) are skipped. -1 if none.
 *
 * @param {string} text
 */
function closingBracket(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && depth-- === 0) return i;
  }
  return -1;
}

/** Drops a closing quote or bracket copied along with a data URI. */
function stripTrailingWrapper(text) {
  let out = text;
  for (let guard = 0; guard < 4; guard++) {
    const before = out;
    out = out.replace(/[\s;]+$/, '');
    // A trailing comma is a list separator, unless it is the data URI's own comma.
    if (out.endsWith(',') && out.indexOf(',') < out.length - 1) out = out.slice(0, -1);
    if (/["'`>]$/.test(out)) out = out.slice(0, -1);
    const open = out.match(/\(/g)?.length ?? 0;
    const close = out.match(/\)/g)?.length ?? 0;
    if (out.endsWith(')') && close > open) out = out.slice(0, -1);
    if (out === before) break;
  }
  return out;
}
