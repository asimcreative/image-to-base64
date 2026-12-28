# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

### Fixed

- File sizes just under a unit boundary, such as 1,048,575 bytes, were shown as `1024 KB` instead of `1 MB`.

## 1.0.1 - 2026-12-21

### Fixed

- Decoding a pasted CSS rule failed when the unquoted `url(data:...)` was followed by another bracket, for example `width:calc(100% - 2px)`: everything up to the last `)` was read as data. The matching bracket now ends the data URI.
- Data URIs copied from JSON with escaped slashes (`data:image\/png;base64,...`, as PHP's `json_encode()` writes them) are now decoded instead of rejected as an invalid media type.
- HEIC and AVIF files stored as a grid of tiles, as phone photos usually are, showed the size of one tile (often 512 x 512) instead of the whole image.
- JPEG width and height now follow the EXIF orientation tag. Phone photos are often stored sideways with an orientation of 5 to 8 and shown rotated by browsers, so the size readout and the `width`/`height` in the HTML and CSS snippets had the two values swapped, which stretched the image.

## 1.0.0 - 2026-12-16

### Added

- Image to Base64 for PNG, JPEG, GIF, WebP, AVIF, SVG, ICO/CUR and BMP (HEIC, TIFF and JPEG XL without preview) from a file picker, drag and drop anywhere on the page, or the clipboard.
- Output as data URI, plain Base64 (optional 76-character lines), CSS background rule, HTML `<img>` with alt and size, Markdown image and JSON string, each escaped for its context.
- URL-encoded SVG data URIs as a smaller alternative to Base64.
- Batch mode with per-image copy, "copy all" as CSS classes or a JSON map, and `.css` / `.json` downloads.
- Size statistics with overhead percentage and inlining advice.
- MIME type detection from magic bytes, with warnings when a file name or data URI claims a different type.
- Width and height read from PNG, GIF, JPEG, WebP, BMP, ICO, AVIF/HEIC and SVG headers.
- Base64 to image decoder that accepts whitespace, missing padding, the URL-safe alphabet, percent escapes, URL-encoded SVG and wrappers such as `url("...")` or `src="..."`, with preview, details, a correctly named download and a clean data URI copy.
- Byte-safe Base64 encoder and decoder working on `Uint8Array`, in chunks.
- Dark and light themes, responsive layout down to 360px, accessible tabs, screen reader announcements, high contrast and reduced motion support.
- Unit tests for every module in `js/lib` with `node:test` and inline byte fixtures.
