/**
 * Size figures for the "is it worth inlining?" panel.
 */
import { encodedLength } from './base64.js';

/**
 * Human-readable byte size: 512 B, 1.5 KB, 2.25 MB (1 KB = 1024 bytes).
 *
 * @param {number} bytes
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const round = (v) => Number(v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2));
  // 1023.99 KB rounds up to 1024 KB: show it as 1 MB instead.
  if (round(value) >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${round(value)} ${units[unit]}`;
}

/**
 * Number with thousands separators (1,234,567).
 *
 * @param {number} n
 */
export function formatCount(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * @typedef {object} EncodeStats
 * @property {number} bytes           original file size
 * @property {number} base64Length    characters of plain Base64
 * @property {number} dataUriLength   characters of the full data URI
 * @property {number} extraBytes      how much larger the data URI is
 * @property {number} overheadPercent extra size as a percentage of the original
 */

/**
 * @param {number} byteLength
 * @param {string} mime
 * @param {number} [dataUriLength] actual length when the data URI is not
 *   Base64 (URL-encoded SVG)
 * @returns {EncodeStats}
 */
export function encodeStats(byteLength, mime, dataUriLength = `data:${mime};base64,`.length + encodedLength(byteLength)) {
  const base64Length = encodedLength(byteLength);
  const extraBytes = dataUriLength - byteLength;
  const overheadPercent = byteLength === 0 ? 0 : Math.round((extraBytes / byteLength) * 1000) / 10;
  return { bytes: byteLength, base64Length, dataUriLength, extraBytes, overheadPercent };
}

/**
 * Advice on inlining, based on the size of the data URI.
 *
 * @param {number} dataUriLength
 * @returns {{ level: 'good' | 'ok' | 'large', message: string }}
 */
export function inlineAdvice(dataUriLength) {
  if (dataUriLength <= 4 * 1024) {
    return {
      level: 'good',
      message: 'Small enough to inline: it saves a request and costs little.',
    };
  }
  if (dataUriLength <= 20 * 1024) {
    return {
      level: 'ok',
      message: 'Fine for an above-the-fold image, but a separate file can be cached on its own.',
    };
  }
  return {
    level: 'large',
    message: 'Large for inlining. It grows your HTML or CSS and cannot be cached separately; a normal file is usually better.',
  };
}
