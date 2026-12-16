/**
 * Image MIME types, file extensions and safe file names.
 */

/** Canonical MIME type -> preferred extension, label and browser support. */
export const IMAGE_TYPES = {
  'image/png': { ext: 'png', label: 'PNG', displayable: true },
  'image/apng': { ext: 'png', label: 'APNG', displayable: true },
  'image/jpeg': { ext: 'jpg', label: 'JPEG', displayable: true },
  'image/gif': { ext: 'gif', label: 'GIF', displayable: true },
  'image/webp': { ext: 'webp', label: 'WebP', displayable: true },
  'image/avif': { ext: 'avif', label: 'AVIF', displayable: true },
  'image/svg+xml': { ext: 'svg', label: 'SVG', displayable: true },
  'image/bmp': { ext: 'bmp', label: 'BMP', displayable: true },
  'image/x-icon': { ext: 'ico', label: 'ICO', displayable: true },
  'image/heic': { ext: 'heic', label: 'HEIC', displayable: false },
  'image/tiff': { ext: 'tif', label: 'TIFF', displayable: false },
  'image/jxl': { ext: 'jxl', label: 'JPEG XL', displayable: false },
};

/** Other names for the same types, seen in the wild. */
const ALIASES = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/jfif': 'image/jpeg',
  'image/x-png': 'image/png',
  'image/svg': 'image/svg+xml',
  'image/vnd.microsoft.icon': 'image/x-icon',
  'image/ico': 'image/x-icon',
  'image/icon': 'image/x-icon',
  'image/x-ms-bmp': 'image/bmp',
  'image/x-bmp': 'image/bmp',
  'image/heif': 'image/heic',
  'image/heic-sequence': 'image/heic',
  'image/heif-sequence': 'image/heic',
  'image/avif-sequence': 'image/avif',
  'image/tif': 'image/tiff',
};

/** Extension (lower case, no dot) -> canonical MIME type. */
const EXTENSIONS = {
  png: 'image/png',
  apng: 'image/apng',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jpe: 'image/jpeg',
  jfif: 'image/jpeg',
  pjpeg: 'image/jpeg',
  pjp: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  svgz: 'image/svg+xml',
  bmp: 'image/bmp',
  dib: 'image/bmp',
  ico: 'image/x-icon',
  cur: 'image/x-icon',
  heic: 'image/heic',
  heif: 'image/heic',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  jxl: 'image/jxl',
};

/**
 * Lower-cases a MIME type, drops parameters and maps aliases
 * (image/jpg -> image/jpeg). Returns '' for empty input.
 *
 * @param {string | null | undefined} mime
 */
export function normalizeMime(mime) {
  if (!mime) return '';
  const base = String(mime).split(';')[0].trim().toLowerCase();
  return ALIASES[base] ?? base;
}

/**
 * Preferred file extension for a MIME type ('bin' when unknown).
 *
 * @param {string} mime
 */
export function extensionForMime(mime) {
  const type = normalizeMime(mime);
  const known = IMAGE_TYPES[type];
  if (known) return known.ext;
  if (type === 'application/pdf') return 'pdf';
  return 'bin';
}

/**
 * Short label for a MIME type ("PNG", "SVG"). Falls back to the subtype.
 *
 * @param {string} mime
 */
export function labelForMime(mime) {
  const type = normalizeMime(mime);
  if (IMAGE_TYPES[type]) return IMAGE_TYPES[type].label;
  const sub = type.split('/')[1];
  return sub ? sub.toUpperCase() : 'Unknown';
}

/**
 * True for image types that current browsers can show in an <img>.
 *
 * @param {string} mime
 */
export function isDisplayable(mime) {
  return Boolean(IMAGE_TYPES[normalizeMime(mime)]?.displayable);
}

/**
 * The extension of a file name, lower case and without the dot ('' if none).
 *
 * @param {string} name
 */
export function extensionOf(name) {
  const base = String(name).split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

/**
 * A file name without its folder and extension.
 *
 * @param {string} name
 */
export function stripExtension(name) {
  const base = String(name).split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

/**
 * MIME type guessed from a file name ('' when unknown).
 *
 * @param {string} name
 */
export function mimeForName(name) {
  return EXTENSIONS[extensionOf(name)] ?? '';
}

/**
 * Makes a string safe to use as a downloaded file name on Windows, macOS and
 * Linux: no folders, reserved characters or control characters.
 *
 * @param {string} name
 * @param {string} [fallback]
 */
export function sanitizeFileName(name, fallback = 'image') {
  let clean = String(name ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .trim()
    .replace(/^[.\s-]+|[.\s-]+$/g, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(clean)) clean = `${clean}-file`;
  if (clean.length > 120) clean = clean.slice(0, 120).trim();
  return clean || fallback;
}

/**
 * File name for a download: the given base name with the right extension
 * for the MIME type, replacing an existing image extension.
 *
 * @param {string} name
 * @param {string} mime
 */
export function downloadName(name, mime) {
  const ext = extensionForMime(mime);
  const current = extensionOf(name);
  const base = current && (EXTENSIONS[current] || current === 'bin' || current === 'txt') ? stripExtension(name) : name;
  return `${sanitizeFileName(base)}.${ext}`;
}
