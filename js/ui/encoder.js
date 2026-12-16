import { encodeBase64, wrapLines } from '../lib/base64.js';
import { buildDataUri, svgToDataUri } from '../lib/data-uri.js';
import { inspectFile } from '../lib/inspect.js';
import { isDisplayable, sanitizeFileName, stripExtension } from '../lib/mime.js';
import { encodeStats, formatBytes, formatCount, inlineAdvice } from '../lib/size.js';
import { altFromName, batchCss, batchJson, buildSnippet, cssClassName } from '../lib/snippets.js';
import { byId, copyText, downloadBlob, h, icon } from './dom.js';

/** Longest output shown in the text box; copy and download always give everything. */
const DISPLAY_LIMIT = 1_000_000;

/**
 * @typedef {object} Item
 * @property {number} id
 * @property {string} name
 * @property {Uint8Array} bytes
 * @property {string} mime
 * @property {string} label
 * @property {{ width: number, height: number } | null} size
 * @property {string[]} warnings
 * @property {string} [error]
 * @property {string} [base64]
 * @property {string} [svgUri]
 * @property {string} [url]   object URL for previews
 * @property {string} [alt]
 * @property {string} [selector]
 */

const utf8 = new TextDecoder();

/**
 * @param {{ toast: (message: string) => void, announce: (message: string) => void }} deps
 */
export function createEncoder({ toast, announce }) {
  const ui = {
    batch: byId('batch'),
    batchTitle: byId('batch-title'),
    list: /** @type {HTMLUListElement} */ (byId('file-list')),
    detail: byId('detail'),
    previewImg: /** @type {HTMLImageElement} */ (byId('preview-img')),
    previewCaption: byId('preview-caption'),
    statType: byId('stat-type'),
    statDims: byId('stat-dims'),
    statBytes: byId('stat-bytes'),
    statB64: byId('stat-b64'),
    statUri: byId('stat-uri'),
    statOverhead: byId('stat-overhead'),
    advice: byId('advice'),
    messages: byId('encode-messages'),
    alt: /** @type {HTMLInputElement} */ (byId('alt-text')),
    selector: /** @type {HTMLInputElement} */ (byId('css-selector')),
    svgField: byId('svg-mode-field'),
    svgMode: /** @type {HTMLSelectElement} */ (byId('svg-mode')),
    includeSize: /** @type {HTMLInputElement} */ (byId('include-size')),
    wrap: /** @type {HTMLInputElement} */ (byId('wrap-lines')),
    formats: byId('formats'),
    output: /** @type {HTMLTextAreaElement} */ (byId('output-text')),
    outputNote: byId('output-note'),
    outputLength: byId('output-length'),
    copyOutput: /** @type {HTMLButtonElement} */ (byId('copy-output')),
    downloadOutput: /** @type {HTMLButtonElement} */ (byId('download-output')),
  };

  /** @type {Item[]} */
  let items = [];
  /** @type {number | null} */
  let selectedId = null;
  let nextId = 1;
  let currentOutput = '';

  const format = () =>
    /** @type {import('../lib/snippets.js').FORMATS[number]} */ (
      /** @type {HTMLInputElement | null} */ (ui.formats.querySelector('input:checked'))?.value ?? 'data-uri'
    );

  const selected = () => items.find((item) => item.id === selectedId) ?? null;
  const goodItems = () => items.filter((item) => !item.error);

  /** @param {Item} item */
  function dataUriFor(item) {
    if (item.mime === 'image/svg+xml' && ui.svgMode.value === 'url') {
      item.svgUri ??= svgToDataUri(utf8.decode(item.bytes));
      return item.svgUri;
    }
    return buildDataUri(item.mime, base64For(item));
  }

  /** @param {Item} item */
  function base64For(item) {
    item.base64 ??= encodeBase64(item.bytes);
    return item.base64;
  }

  /** @param {Item} item */
  const snippetItem = (item) => ({ name: item.name, dataUri: dataUriFor(item), size: item.size });

  /** @param {Item} item */
  function sizeText(item) {
    return item.size ? `${formatCount(item.size.width)} × ${formatCount(item.size.height)} px` : 'Unknown';
  }

  // ---------- List ----------

  /** @param {Item} item */
  function renderItem(item) {
    const thumb = h('span', { class: 'thumb', 'aria-hidden': 'true' });
    if (item.url && isDisplayable(item.mime)) {
      thumb.append(h('img', { src: item.url, alt: '', loading: 'lazy', decoding: 'async' }));
    } else if (item.error) {
      thumb.append(icon('alert'));
    } else {
      thumb.append(h('span', { class: 'file-meta', text: item.label }));
    }

    const meta = item.error
      ? item.error
      : `${item.label} · ${formatBytes(item.bytes.length)}${item.size ? ` · ${item.size.width}×${item.size.height}` : ''}`;

    const select = h(
      'button',
      {
        type: 'button',
        class: 'file-select',
        'aria-pressed': String(item.id === selectedId),
        'aria-label': `${item.name}: ${meta}`,
        disabled: Boolean(item.error),
      },
      [thumb, h('span', { class: 'file-text' }, [h('span', { class: 'file-name', text: item.name }), h('span', { class: 'file-meta', text: meta })])],
    );
    select.addEventListener('click', () => selectItem(item.id));

    const actions = [];
    if (!item.error) {
      const copy = h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Copy data URI of ${item.name}`, title: 'Copy data URI' }, [icon('copy')]);
      copy.addEventListener('click', async () => {
        toast((await copyText(dataUriFor(item))) ? `Copied the data URI of ${item.name}` : 'Copy failed');
      });
      actions.push(copy);
    }
    const remove = h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${item.name}`, title: 'Remove' }, [icon('x')]);
    remove.addEventListener('click', () => removeItem(item.id));
    actions.push(remove);

    const classes = ['file-item'];
    if (item.id === selectedId) classes.push('is-selected');
    if (item.error) classes.push('has-error');
    return h('li', { class: classes.join(' '), 'data-id': String(item.id) }, [select, ...actions]);
  }

  function renderList() {
    ui.list.replaceChildren(...items.map(renderItem));
    ui.batch.hidden = items.length === 0;
    const good = goodItems().length;
    ui.batchTitle.textContent = items.length === 1 ? '1 image' : `${items.length} images`;
    for (const id of ['copy-all-css', 'copy-all-json', 'download-css', 'download-json']) {
      /** @type {HTMLButtonElement} */ (byId(id)).disabled = good === 0;
    }
  }

  // ---------- Detail ----------

  function renderDetail() {
    const item = selected();
    ui.detail.hidden = !item;
    if (!item) return;

    if (item.url && isDisplayable(item.mime)) {
      ui.previewImg.src = item.url;
      ui.previewImg.hidden = false;
      ui.previewImg.alt = `Preview of ${item.name}`;
    } else {
      ui.previewImg.removeAttribute('src');
      ui.previewImg.hidden = true;
    }
    ui.previewImg.classList.toggle('is-tiny', Boolean(item.size && item.size.width < 64 && item.size.height < 64));
    ui.previewCaption.textContent = isDisplayable(item.mime) ? item.name : `${item.name} (this browser cannot preview ${item.label})`;

    const isSvg = item.mime === 'image/svg+xml';
    ui.svgField.hidden = !isSvg;
    const uri = dataUriFor(item);
    const stats = encodeStats(item.bytes.length, item.mime, uri.length);
    ui.statType.textContent = `${item.label} (${item.mime})`;
    ui.statDims.textContent = sizeText(item);
    ui.statBytes.textContent = formatBytes(stats.bytes);
    ui.statB64.textContent = `${formatCount(stats.base64Length)} chars`;
    ui.statUri.textContent = `${formatCount(stats.dataUriLength)} chars`;
    ui.statOverhead.textContent = `${stats.overheadPercent > 0 ? '+' : ''}${stats.overheadPercent}%`;

    const advice = inlineAdvice(stats.dataUriLength);
    ui.advice.dataset.level = advice.level;
    ui.advice.textContent = advice.message;

    ui.messages.replaceChildren(
      ...item.warnings.map((text) => h('li', { class: 'is-warning' }, [icon('alert'), h('span', { text })])),
    );

    ui.alt.value = item.alt ?? altFromName(item.name);
    ui.selector.value = item.selector ?? '';
    ui.selector.placeholder = `.${cssClassName(item.name)}`;
    renderOutput();
  }

  function renderOutput() {
    const item = selected();
    if (!item) return;
    const fmt = format();
    const options = { alt: ui.alt.value, selector: ui.selector.value, includeSize: ui.includeSize.checked };
    let text;
    if (fmt === 'base64') {
      text = ui.wrap.checked ? wrapLines(base64For(item), 76) : base64For(item);
    } else {
      text = buildSnippet(fmt, snippetItem(item), options);
    }
    currentOutput = text;

    if (text.length > DISPLAY_LIMIT) {
      ui.output.value = `${text.slice(0, DISPLAY_LIMIT)}\n…`;
    } else {
      ui.output.value = text;
    }

    const notes = [];
    if (text.length > DISPLAY_LIMIT) notes.push(`Showing the first ${formatCount(DISPLAY_LIMIT)} characters. Copy and Download give you the full text.`);
    if (fmt === 'markdown') notes.push('GitHub and many Markdown viewers strip data: URLs from images; editors and static site tools often allow them.');
    if (fmt === 'base64' && item.mime === 'image/svg+xml' && ui.svgMode.value === 'url') notes.push('Plain Base64 of the SVG file. The other formats use the URL-encoded SVG chosen above.');
    ui.outputNote.textContent = notes.join(' ');
    ui.outputLength.textContent = `${formatCount(text.length)} characters`;
  }

  /** @param {number} id */
  function selectItem(id) {
    selectedId = id;
    renderList();
    renderDetail();
    const button = ui.list.querySelector(`[data-id="${id}"] .file-select`);
    if (button instanceof HTMLElement && document.activeElement?.closest('.file-list')) button.focus();
  }

  /** @param {number} id */
  function removeItem(id) {
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) return;
    const [removed] = items.splice(index, 1);
    if (removed.url) URL.revokeObjectURL(removed.url);
    if (selectedId === id) {
      const next = items.slice(index).find((item) => !item.error) ?? [...items].reverse().find((item) => !item.error);
      selectedId = next?.id ?? null;
    }
    renderList();
    renderDetail();
    announce(`Removed ${removed.name}`);
    const focusTarget = ui.list.querySelector('.file-select:not(:disabled)') ?? byId('file-input');
    if (focusTarget instanceof HTMLElement) focusTarget.focus();
  }

  function clearAll() {
    for (const item of items) if (item.url) URL.revokeObjectURL(item.url);
    items = [];
    selectedId = null;
    renderList();
    renderDetail();
    announce('Cleared all images');
    byId('file-input').focus();
  }

  /**
   * Natural size from the browser, for formats whose header could not be read.
   *
   * @param {Item} item
   */
  function measure(item) {
    if (item.size || !item.url || !isDisplayable(item.mime) || item.mime === 'image/svg+xml') return;
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth && img.naturalHeight) {
        item.size = { width: img.naturalWidth, height: img.naturalHeight };
        renderList();
        if (item.id === selectedId) renderDetail();
      }
    };
    img.src = item.url;
  }

  /**
   * Reads and encodes files, one after another.
   *
   * @param {Iterable<File>} files
   */
  async function addFiles(files) {
    const list = [...files];
    if (list.length === 0) return;
    let firstNew = null;
    let added = 0;
    for (const file of list) {
      let bytes;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        bytes = new Uint8Array();
      }
      const check = inspectFile({ name: file.name, type: file.type, bytes });
      /** @type {Item} */
      const item = {
        id: nextId++,
        name: file.name || 'image',
        bytes: check.ok ? bytes : new Uint8Array(),
        mime: check.mime,
        label: check.label,
        size: check.size,
        warnings: check.warnings,
        error: check.ok ? undefined : check.error,
      };
      if (check.ok) {
        item.url = URL.createObjectURL(new Blob([bytes], { type: check.mime }));
        firstNew ??= item.id;
        added++;
      }
      items.push(item);
      measure(item);
    }
    if (firstNew !== null && (selectedId === null || list.length === 1)) selectedId = firstNew;
    renderList();
    renderDetail();
    const failed = list.length - added;
    announce(`${added} image${added === 1 ? '' : 's'} converted${failed ? `, ${failed} skipped` : ''}`);
    if (failed && !added) toast('That file is not an image this tool can read');
  }

  // ---------- Events ----------

  ui.formats.addEventListener('change', renderOutput);
  ui.includeSize.addEventListener('change', renderOutput);
  ui.wrap.addEventListener('change', () => {
    if (ui.wrap.checked && format() !== 'base64') {
      /** @type {HTMLInputElement} */ (ui.formats.querySelector('input[value="base64"]')).checked = true;
    }
    renderOutput();
  });
  ui.svgMode.addEventListener('change', () => {
    renderList();
    renderDetail();
  });
  ui.alt.addEventListener('input', () => {
    const item = selected();
    if (item) item.alt = ui.alt.value;
    renderOutput();
  });
  ui.selector.addEventListener('input', () => {
    const item = selected();
    if (item) item.selector = ui.selector.value;
    renderOutput();
  });

  ui.copyOutput.addEventListener('click', async () => {
    toast((await copyText(currentOutput)) ? 'Copied' : 'Copy failed');
  });

  ui.downloadOutput.addEventListener('click', () => {
    const item = selected();
    if (!item) return;
    const ext = { 'data-uri': 'txt', base64: 'txt', css: 'css', html: 'html', markdown: 'md', json: 'json' }[format()];
    downloadBlob(currentOutput, `${sanitizeFileName(stripExtension(item.name))}-${format()}.${ext}`, 'text/plain;charset=utf-8');
  });

  const allCss = () => batchCss(goodItems().map(snippetItem), { includeSize: ui.includeSize.checked });
  const allJson = () => batchJson(goodItems().map(snippetItem));

  byId('copy-all-css').addEventListener('click', async () => {
    const count = goodItems().length;
    toast((await copyText(allCss())) ? `Copied ${count} CSS rule${count === 1 ? '' : 's'}` : 'Copy failed');
  });
  byId('copy-all-json').addEventListener('click', async () => {
    toast((await copyText(allJson())) ? 'Copied the JSON map' : 'Copy failed');
  });
  byId('download-css').addEventListener('click', () => downloadBlob(allCss(), 'images.css', 'text/css;charset=utf-8'));
  byId('download-json').addEventListener('click', () => downloadBlob(allJson(), 'images.json', 'application/json'));
  byId('clear-all').addEventListener('click', clearAll);

  return { addFiles };
}
