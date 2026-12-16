import { encodeBase64, isBase64 } from '../lib/base64.js';
import { buildDataUri, extractCandidate, isDataUri } from '../lib/data-uri.js';
import { analyzeInput } from '../lib/inspect.js';
import { extensionForMime, isDisplayable, sanitizeFileName } from '../lib/mime.js';
import { formatBytes, formatCount } from '../lib/size.js';
import { byId, copyText, debounce, downloadBlob, h, icon } from './dom.js';

/**
 * @param {{ toast: (message: string) => void, announce: (message: string) => void }} deps
 */
export function createDecoder({ toast, announce }) {
  const ui = {
    input: /** @type {HTMLTextAreaElement} */ (byId('decode-input')),
    status: byId('decode-status'),
    result: byId('decode-result'),
    img: /** @type {HTMLImageElement} */ (byId('decode-img')),
    caption: byId('decode-caption'),
    type: byId('dec-type'),
    dims: byId('dec-dims'),
    bytes: byId('dec-bytes'),
    source: byId('dec-source'),
    messages: byId('decode-messages'),
    name: /** @type {HTMLInputElement} */ (byId('decode-name')),
    ext: byId('decode-ext'),
    download: /** @type {HTMLButtonElement} */ (byId('decode-download')),
    copyUri: /** @type {HTMLButtonElement} */ (byId('decode-copy-uri')),
    clear: /** @type {HTMLButtonElement} */ (byId('decode-clear')),
  };

  /** @type {ReturnType<typeof analyzeInput> | null} */
  let current = null;
  /** @type {string | null} */
  let url = null;

  function reset() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    current = null;
    ui.result.hidden = true;
    ui.img.removeAttribute('src');
  }

  function run() {
    const text = ui.input.value;
    reset();
    ui.status.className = 'status';
    if (!text.trim()) {
      ui.status.textContent = '';
      return;
    }

    const result = analyzeInput(text);
    if (!result.ok || !result.bytes) {
      ui.status.className = 'status is-error';
      ui.status.textContent = result.error ?? 'Could not decode this text.';
      return;
    }

    current = result;
    const blob = new Blob([result.bytes], { type: result.mime });
    url = URL.createObjectURL(blob);

    ui.status.className = 'status is-ok';
    ui.status.textContent = `Decoded a ${result.label} image, ${formatBytes(result.bytes.length)}.`;

    if (isDisplayable(result.mime)) {
      ui.img.hidden = false;
      ui.img.src = url;
      ui.caption.textContent = '';
    } else {
      ui.img.hidden = true;
      ui.caption.textContent = `Most browsers cannot show ${result.label} images. You can still download the file.`;
    }
    ui.img.classList.toggle('is-tiny', Boolean(result.size && result.size.width < 64 && result.size.height < 64));

    ui.type.textContent = `${result.label} (${result.mime})`;
    ui.dims.textContent = result.size ? `${formatCount(result.size.width)} × ${formatCount(result.size.height)} px` : 'Unknown';
    ui.bytes.textContent =
      result.bytes.length < 1024 ? formatBytes(result.bytes.length) : `${formatBytes(result.bytes.length)} (${formatCount(result.bytes.length)} bytes)`;
    ui.source.textContent = result.source === 'data-uri' ? 'Data URI' : 'Plain Base64';
    ui.ext.textContent = `.${extensionForMime(result.mime)}`;

    ui.messages.replaceChildren(
      ...result.warnings.map((text) => h('li', { class: 'is-warning' }, [icon('alert'), h('span', { text })])),
      ...result.notes.map((text) => h('li', {}, [icon('check'), h('span', { text })])),
    );
    ui.result.hidden = false;
  }

  const runSoon = debounce(run, 200);

  ui.img.addEventListener('error', () => {
    if (!current || !ui.img.getAttribute('src')) return;
    ui.img.hidden = true;
    ui.caption.textContent = `This browser could not draw the image. The data may be damaged; you can still download it as .${extensionForMime(current.mime)}.`;
  });
  ui.img.addEventListener('load', () => {
    if (!current) return;
    if (!current.size && ui.img.naturalWidth) {
      ui.dims.textContent = `${formatCount(ui.img.naturalWidth)} × ${formatCount(ui.img.naturalHeight)} px`;
    }
  });

  ui.input.addEventListener('input', () => {
    // Large pastes decode right away; typing waits for a pause.
    if (ui.input.value.length > 5000) run();
    else runSoon();
  });

  ui.download.addEventListener('click', () => {
    if (!current?.bytes) return;
    const name = `${sanitizeFileName(ui.name.value)}.${extensionForMime(current.mime)}`;
    downloadBlob(new Blob([current.bytes], { type: current.mime }), name, current.mime);
    announce(`Downloading ${name}`);
  });

  ui.copyUri.addEventListener('click', async () => {
    if (!current?.bytes) return;
    const uri = buildDataUri(current.mime, encodeBase64(current.bytes));
    toast((await copyText(uri)) ? 'Copied a clean data URI' : 'Copy failed');
  });

  ui.clear.addEventListener('click', () => {
    ui.input.value = '';
    run();
    ui.input.focus();
  });

  return {
    /** @param {string} text */
    setInput(text) {
      ui.input.value = text;
      run();
      ui.input.focus();
    },
    /** @param {string} text */
    looksDecodable(text) {
      const candidate = extractCandidate(text);
      if (isDataUri(candidate)) return true;
      return candidate.length > 16 && isBase64(candidate) && analyzeInput(candidate).ok;
    },
  };
}
