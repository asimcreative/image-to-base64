# Image to Base64 Converter: free online image to Base64 and Base64 to image tool

Image to Base64 Converter is a free, open-source online tool for web developers and email designers that turns PNG, JPG, GIF, WebP, SVG, ICO, BMP and AVIF files into Base64 strings and **data URIs**, with ready-to-paste CSS `background-image`, HTML `<img>`, Markdown and JSON code. It also works the other way: paste Base64 or a data URI and download the **Base64 to image** result with the right file extension. It is a single static page built by [Muhammad Asim Saleem](https://www.asimsaleem.dev) that runs entirely in your browser; nothing is uploaded.

**Live tool:** https://asimcreative.github.io/image-to-base64/ · **Run locally:** `git clone https://github.com/asimcreative/image-to-base64.git && cd image-to-base64 && npx serve .`

[![CI](https://github.com/asimcreative/image-to-base64/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/image-to-base64/actions/workflows/ci.yml) ![License: MIT](https://img.shields.io/badge/license-MIT-00a67d) ![No build step](https://img.shields.io/badge/build-none-00a67d) ![Dependencies: 0](https://img.shields.io/badge/dependencies-0-00a67d) ![Tests: node --test](https://img.shields.io/badge/tests-node%20--test-00a67d)

![Image to Base64 Converter: two images in the batch list, size figures for the selected PNG and its data URI ready to copy](docs/screenshot.png)

## Features

- **Image to Base64:** drop files anywhere on the page, paste an image with <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>V</kbd>, or pick files. PNG, JPEG, GIF, WebP, AVIF, SVG, ICO/CUR and BMP; HEIC, TIFF and JPEG XL are encoded too (most browsers cannot preview them).
- **Six output formats:** data URI, plain Base64 (optionally wrapped at 76 characters), CSS background rule, HTML `<img>` with `alt`, `width` and `height`, Markdown image, and a JSON string. Every value is escaped for where it goes.
- **Compact SVG:** SVG files can use a URL-encoded data URI (`data:image/svg+xml,%3Csvg ...`), usually smaller than Base64, or plain Base64.
- **Batch mode:** convert many images at once, copy any one with a click, then **copy all as CSS** (one class per file, unique names) or **as a JSON map** of file name to data URI, or download `images.css` / `images.json`.
- **Size stats:** file size, Base64 length, data URI length, overhead in percent, and plain advice on whether the image is small enough to inline.
- **Real type detection:** the MIME type comes from the file's magic bytes, not the file name. A `.png` that is really a JPEG becomes `data:image/jpeg;...` and you get a warning.
- **Dimensions** are read straight from the PNG, GIF, JPEG, WebP (VP8, VP8L, VP8X), BMP, ICO, AVIF/HEIC and SVG headers.
- **Base64 to image:** paste Base64 or a data URI and get a preview, type, size and a download with the correct extension. Spaces, line breaks, missing `=` padding, the URL-safe alphabet (`-`, `_`), `%2B`-style escapes, URL-encoded SVG and wrappers such as `url("...")`, `src="..."` or a JSON string are all handled.
- **Clear errors:** invalid input names the first bad character and its position. PDF, ZIP and other non-image data is recognised and refused by name. A data URI whose declared type does not match its bytes gets a warning, and **Copy clean data URI** gives you a corrected one.
- **Private and offline:** no server, no uploads, no tracking, no external requests. Decoded images are shown with `<img>`, so scripts inside an SVG never run.
- Dark and light themes (follows your system until you choose), responsive down to 360px, keyboard accessible tabs and lists, screen reader announcements, high contrast and reduced motion support.

## Examples

A 307-byte PNG becomes:

```text
data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAA+klEQVR42sXV...
```

CSS output (with **Add width and height** on):

```css
.logo {
  background-image: url("data:image/png;base64,iVBORw0KGgo...");
  background-repeat: no-repeat;
  background-size: contain;
  width: 24px;
  height: 24px;
}
```

HTML output:

```html
<img src="data:image/png;base64,iVBORw0KGgo..." alt="logo" width="24" height="24">
```

URL-encoded SVG:

```text
data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Ccircle r='4' cx='5' cy='5' fill='%23f00'/%3E%3C/svg%3E
```

Batch JSON:

```json
{
  "logo.png": "data:image/png;base64,iVBORw0KGgo...",
  "icon.svg": "data:image/svg+xml,%3Csvg ..."
}
```

## Usage

1. Open the [live demo](https://asimcreative.github.io/image-to-base64/), or run it locally (below).
2. **Image to Base64:** drop or paste images, select one in the list, choose a format, then **Copy** or **Download**. Set the alt text and CSS selector per image.
3. **Base64 to Image:** paste the text into the box. The result appears as you paste; name the file and press **Download image**.

Pasting Base64 or a data URI anywhere outside a text field opens the decoder for you.

## Run locally

ES modules do not load from `file://`, so serve the folder over HTTP:

```bash
git clone https://github.com/asimcreative/image-to-base64.git
cd image-to-base64
npm start            # runs: npx serve .
```

Any static server works, for example `python -m http.server`. There is nothing to install or build.

Run the tests (Node.js 20 or newer, no dependencies):

```bash
npm test
```

The tests cover the Base64 encoder and decoder (checked against Node's `Buffer` for every length from 0 to 300 and across chunk boundaries), data URI parsing and building, magic-byte type detection, header dimension reading, snippet escaping, file name helpers and the encode/decode checks. Image fixtures are written as bytes in `tests/fixtures.js`, so there are no binary files in the repository.

## Use the modules in your own code

The logic lives in plain ES modules under `js/lib/` with no DOM access:

```js
import { encodeBase64, decodeBase64 } from './js/lib/base64.js';
import { parseDataUri, buildDataUri, svgToDataUri } from './js/lib/data-uri.js';
import { sniffMime } from './js/lib/sniff.js';
import { readDimensions } from './js/lib/dimensions.js';

const bytes = new Uint8Array(await file.arrayBuffer());
const type = sniffMime(bytes);                 // { mime: 'image/png', ext: 'png', label: 'PNG', image: true }
const uri = buildDataUri(type.mime, bytes);    // 'data:image/png;base64,...'
const size = readDimensions(bytes, type.mime); // { width: 24, height: 24 }
const back = parseDataUri(uri).bytes;          // Uint8Array, same as bytes
```

`encodeBase64` and `decodeBase64` work on `Uint8Array`, so they handle any binary data (unlike `btoa`, which only takes Latin-1 text) and large files.

## Project structure

```text
index.html          page markup, SEO and Open Graph tags
css/style.css       styles, dark and light themes
js/main.js          wiring: tabs, drag and drop, paste
js/lib/             pure, tested logic (Base64, data URIs, sniffing, sizes, snippets)
js/ui/              DOM code for the encoder, decoder, tabs and theme
tests/              node:test suites and byte fixtures
docs/screenshot.png screenshot for this README and link previews
```

## FAQ

### Is this image to Base64 converter free?

Yes. It is free and open source under the MIT License, with no sign-up and no ads.

### Is my image uploaded anywhere?

No. Files are read with the browser's File API and encoded by code on this page. There is no server side at all.

### Why is the Base64 version bigger?

Base64 stores every 3 bytes as 4 characters, so it is about 33% larger, plus the `data:image/...;base64,` prefix. Gzip and Brotli win back part of that on text files.

### When should I inline an image as a data URI?

For small icons, logos and placeholders (roughly under 4 KB), single-file HTML pages, HTML emails and JSON payloads. For larger images a normal file is better because the browser can cache it separately and load it lazily.

### Why does a data URI image not show in my GitHub README?

GitHub removes `data:` URLs from images for safety. Commit the image file and link to it instead.

### Which browsers are supported?

Current Chrome, Edge, Firefox and Safari. AVIF previews need a browser with AVIF support; HEIC, TIFF and JPEG XL are recognised and can be downloaded, but usually not previewed.

### Is there a size limit?

Files up to 50 MB are accepted. Very long output is shown as a preview in the text box, while Copy and Download always give the full text.

## License

[MIT](LICENSE) © 2026 Muhammad Asim Saleem

Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev)
