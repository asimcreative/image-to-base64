/**
 * Built-in sample images for the "Try a sample" buttons, so the page can be
 * tried without picking a file.
 */

/** A 24 x 24 PNG with transparency (307 bytes). */
export const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAA+klEQVR42sXV207CQBSF4RXvufKVK4oitQrWyksAETwFRDFy0ijI+yzChWbTzkxnSCfspLffP2lnp8Be5/eWWCbEIiF+bojvmPiKic9rYt4gZnViWqdffHJFjC8dIqsmnfGPiHiPiNEF/eJvIfEasrjXosKHNfrFX86JQZXO+MFhaesx4v0q8XwmIgY8DWdCOvzpVAQcTp4J6PDHigjsiP9HVPiDDGg+qHVAhd+fiIDmtlgHVHjvWAQ0V9E6oMK7ZREw3POd8TsZMCxRbkCHd45EwGJDnU6+wdtBaptt1l93W3Lxv/GKb6YIvBXk/BO84nIKey2m8YoXNGsKiVGGRj7orAAAAABJRU5ErkJggg==';

/** A small SVG icon. */
export const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#00a67d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <rect x="3.5" y="4.5" width="17" height="15" rx="3"/>
  <path d="m3.5 16 4.5-4.5 3.5 3.5 2.5-2.5 6.5 6.5"/>
  <circle cx="15.5" cy="9" r="1.6"/>
</svg>
`;

/** CSS rule with a data URI, to show that wrappers are handled when decoding. */
export const SAMPLE_DECODE = `.badge {\n  background-image: url("data:image/png;base64,${SAMPLE_PNG_BASE64}");\n}`;
