import { decodeBase64 } from './lib/base64.js';
import { createDecoder } from './ui/decoder.js';
import { byId, createToast } from './ui/dom.js';
import { createEncoder } from './ui/encoder.js';
import { SAMPLE_DECODE, SAMPLE_PNG_BASE64, SAMPLE_SVG } from './ui/samples.js';
import { initTabs } from './ui/tabs.js';
import { initTheme } from './ui/theme.js';

initTheme(/** @type {HTMLButtonElement | null} */ (document.getElementById('theme-toggle')));

const toast = createToast(byId('toast'));
const announcer = byId('announcer');
/** @param {string} message */
const announce = (message) => {
  announcer.textContent = '';
  // A fresh text node makes screen readers read repeated messages again.
  requestAnimationFrame(() => {
    announcer.textContent = message;
  });
};

const tabs = initTabs(byId('tab-encode').parentElement ?? document.body);
const encoder = createEncoder({ toast, announce });
const decoder = createDecoder({ toast, announce });

// ---------- File picker ----------

const fileInput = /** @type {HTMLInputElement} */ (byId('file-input'));
fileInput.addEventListener('change', async () => {
  if (fileInput.files) await encoder.addFiles(fileInput.files);
  fileInput.value = '';
});

byId('sample-btn').addEventListener('click', () => {
  encoder.addFiles([
    new File([decodeBase64(SAMPLE_PNG_BASE64)], 'sample-badge.png', { type: 'image/png' }),
    new File([SAMPLE_SVG], 'sample-icon.svg', { type: 'image/svg+xml' }),
  ]);
});

// ---------- Drag and drop anywhere on the page ----------

const dropzone = byId('dropzone');
const overlay = byId('drop-overlay');
let dragDepth = 0;

/** @param {DragEvent} event */
const hasFiles = (event) => Boolean(event.dataTransfer && [...event.dataTransfer.types].includes('Files'));

const hideOverlay = () => {
  dragDepth = 0;
  overlay.classList.remove('is-visible');
  dropzone.classList.remove('is-over');
};

window.addEventListener('dragenter', (event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  dragDepth++;
  overlay.classList.add('is-visible');
  dropzone.classList.add('is-over');
});

window.addEventListener('dragover', (event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
});

window.addEventListener('dragleave', (event) => {
  if (!hasFiles(event)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) hideOverlay();
});

window.addEventListener('drop', (event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  hideOverlay();
  const files = event.dataTransfer?.files;
  if (files && files.length) {
    tabs.show('tab-encode');
    encoder.addFiles(files);
  }
});

// ---------- Paste ----------

let pasteCount = 0;

/** @param {EventTarget | null} target */
const isTextField = (target) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && ['text', 'search', 'url', 'email', 'number'].includes(target.type)) ||
  (target instanceof HTMLElement && target.isContentEditable);

document.addEventListener('paste', (event) => {
  const data = event.clipboardData;
  if (!data) return;

  const files = [...data.files].filter((file) => file.type.startsWith('image/') || file.name);
  if (files.length) {
    event.preventDefault();
    const named = files.map((file) => {
      if (file.name && file.name !== 'image.png') return file;
      pasteCount++;
      const ext = (file.type.split('/')[1] ?? 'png').replace('svg+xml', 'svg').replace('jpeg', 'jpg');
      return new File([file], `pasted-image-${pasteCount}.${ext}`, { type: file.type });
    });
    tabs.show('tab-encode');
    encoder.addFiles(named);
    return;
  }

  // Text pasted outside a field: treat Base64 or a data URI as something to decode.
  if (isTextField(event.target)) return;
  const text = data.getData('text/plain');
  if (text && text.trim().length > 16 && decoder.looksDecodable(text)) {
    event.preventDefault();
    tabs.show('tab-decode');
    decoder.setInput(text);
  }
});

// ---------- Decode samples ----------

byId('decode-sample').addEventListener('click', () => decoder.setInput(SAMPLE_DECODE));
