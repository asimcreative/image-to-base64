/**
 * Ready-to-paste code for an encoded image: CSS, HTML, Markdown and JSON.
 * Every value is escaped for the place it goes.
 */
import { stripExtension } from './mime.js';

/** @typedef {{ width: number, height: number } | null | undefined} Size */

/**
 * @typedef {object} SnippetItem
 * @property {string} name     original file name
 * @property {string} dataUri  full data URI
 * @property {string} [base64] plain Base64 (for the "base64" format)
 * @property {Size} [size]
 */

/**
 * @typedef {object} SnippetOptions
 * @property {string} [alt]            alt text for HTML and Markdown
 * @property {string} [selector]       CSS selector
 * @property {boolean} [includeSize]  add width/height
 */

export const FORMATS = /** @type {const} */ (['data-uri', 'base64', 'css', 'html', 'markdown', 'json']);

/**
 * Escapes text for a double-quoted HTML attribute or element content.
 *
 * @param {string} text
 */
export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Escapes text for a double-quoted CSS string, as in url("...").
 *
 * @param {string} text
 */
export function escapeCssString(text) {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r\n|\r|\n|\f/g, '\\a ');
}

/**
 * Escapes Markdown image alt text.
 *
 * @param {string} text
 */
export function escapeMarkdownAlt(text) {
  return String(text)
    .replace(/[\r\n]+/g, ' ')
    .replace(/([\\[\]])/g, '\\$1');
}

/**
 * Makes a Markdown link destination safe: spaces and brackets are escaped
 * so the URL does not end early.
 *
 * @param {string} url
 */
export function markdownUrl(url) {
  return String(url).replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
}

/**
 * A CSS class name made from a file name: "My Logo@2x.png" -> "my-logo-2x".
 *
 * @param {string} fileName
 * @param {string} [prefix] used when the name would start with a digit or is empty
 */
export function cssClassName(fileName, prefix = 'img') {
  const slug = stripExtension(fileName)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) return prefix;
  return /^[a-z_]/.test(slug) ? slug : `${prefix}-${slug}`;
}

/**
 * Default alt text from a file name: "team-photo_2024.jpg" -> "team photo 2024".
 *
 * @param {string} fileName
 */
export function altFromName(fileName) {
  return stripExtension(fileName)
    .replace(/[-_.+]+/g, ' ')
    .replace(/@\d+x\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Makes names unique by adding -2, -3 ... to repeats.
 *
 * @param {string[]} names
 */
export function uniqueNames(names) {
  const seen = new Map();
  return names.map((name) => {
    const count = seen.get(name) ?? 0;
    seen.set(name, count + 1);
    if (count === 0) return name;
    let candidate = `${name}-${count + 1}`;
    while (seen.has(candidate)) candidate = `${candidate}-x`;
    seen.set(candidate, 1);
    return candidate;
  });
}

/**
 * Cleans a user-entered selector: no braces or line breaks.
 *
 * @param {string | undefined} selector
 * @param {string} fallback
 */
export function cleanSelector(selector, fallback) {
  const clean = String(selector ?? '')
    .replace(/[{}\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean || fallback;
}

/** @param {number} n */
const px = (n) => `${Math.round(n * 100) / 100}px`;

/**
 * CSS rule with the image as a background.
 *
 * @param {SnippetItem} item
 * @param {SnippetOptions} [options]
 */
export function cssSnippet(item, options = {}) {
  const selector = cleanSelector(options.selector, `.${cssClassName(item.name)}`);
  const lines = [`${selector} {`, `  background-image: url("${escapeCssString(item.dataUri)}");`, '  background-repeat: no-repeat;'];
  if (options.includeSize && item.size) {
    lines.push('  background-size: contain;', `  width: ${px(item.size.width)};`, `  height: ${px(item.size.height)};`);
  }
  lines.push('}');
  return lines.join('\n');
}

/**
 * HTML <img> element.
 *
 * @param {SnippetItem} item
 * @param {SnippetOptions} [options]
 */
export function htmlSnippet(item, options = {}) {
  const alt = options.alt ?? '';
  let tag = `<img src="${escapeHtml(item.dataUri)}" alt="${escapeHtml(alt)}"`;
  if (options.includeSize && item.size) {
    tag += ` width="${Math.round(item.size.width)}" height="${Math.round(item.size.height)}"`;
  }
  return `${tag}>`;
}

/**
 * Markdown image. Many Markdown viewers (including GitHub) do not show
 * data URIs, so the UI mentions that next to this format.
 *
 * @param {SnippetItem} item
 * @param {SnippetOptions} [options]
 */
export function markdownSnippet(item, options = {}) {
  return `![${escapeMarkdownAlt(options.alt ?? '')}](${markdownUrl(item.dataUri)})`;
}

/**
 * The data URI as a JSON string literal.
 *
 * @param {SnippetItem} item
 */
export function jsonSnippet(item) {
  return JSON.stringify(item.dataUri);
}

/**
 * Snippet in one of the FORMATS.
 *
 * @param {(typeof FORMATS)[number]} format
 * @param {SnippetItem} item
 * @param {SnippetOptions} [options]
 */
export function buildSnippet(format, item, options = {}) {
  switch (format) {
    case 'data-uri':
      return item.dataUri;
    case 'base64':
      return item.base64 ?? item.dataUri.slice(item.dataUri.indexOf(',') + 1);
    case 'css':
      return cssSnippet(item, options);
    case 'html':
      return htmlSnippet(item, options);
    case 'markdown':
      return markdownSnippet(item, options);
    case 'json':
      return jsonSnippet(item);
    default:
      throw new Error(`Unknown format "${format}"`);
  }
}

/**
 * One CSS class per image, with unique class names.
 *
 * @param {SnippetItem[]} items
 * @param {{ includeSize?: boolean }} [options]
 */
export function batchCss(items, options = {}) {
  const names = uniqueNames(items.map((item) => cssClassName(item.name)));
  return items.map((item, i) => cssSnippet(item, { selector: `.${names[i]}`, includeSize: options.includeSize })).join('\n\n') + '\n';
}

/**
 * JSON object that maps each file name to its data URI.
 *
 * @param {SnippetItem[]} items
 */
export function batchJson(items) {
  const names = uniqueNames(items.map((item) => item.name || 'image'));
  /** @type {Record<string, string>} */
  const map = {};
  items.forEach((item, i) => {
    map[names[i]] = item.dataUri;
  });
  return JSON.stringify(map, null, 2) + '\n';
}
