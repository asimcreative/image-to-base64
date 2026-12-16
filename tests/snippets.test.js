import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FORMATS,
  altFromName,
  batchCss,
  batchJson,
  buildSnippet,
  cleanSelector,
  cssClassName,
  cssSnippet,
  escapeCssString,
  escapeHtml,
  escapeMarkdownAlt,
  htmlSnippet,
  jsonSnippet,
  markdownSnippet,
  markdownUrl,
  uniqueNames,
} from '../js/lib/snippets.js';

const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const item = { name: 'pixel.gif', dataUri: GIF, size: { width: 1, height: 1 } };

test('escapeHtml', () => {
  assert.equal(escapeHtml('a "b" <c> & d'), 'a &quot;b&quot; &lt;c&gt; &amp; d');
  assert.equal(escapeHtml("it's"), "it's");
});

test('escapeCssString', () => {
  assert.equal(escapeCssString('a"b\\c'), 'a\\"b\\\\c');
  assert.equal(escapeCssString('line\nbreak'), 'line\\a break');
});

test('escapeMarkdownAlt and markdownUrl', () => {
  assert.equal(escapeMarkdownAlt('a [b] \\ c\nd'), 'a \\[b\\] \\\\ c d');
  assert.equal(markdownUrl("data:image/svg+xml,%3Cg transform='rotate(45)'/%3E"), "data:image/svg+xml,%3Cg%20transform='rotate%2845%29'/%3E");
});

test('cssClassName', () => {
  assert.equal(cssClassName('My Logo@2x.png'), 'my-logo-2x');
  assert.equal(cssClassName('icons/arrow_right.svg'), 'arrow_right');
  assert.equal(cssClassName('404.png'), 'img-404');
  assert.equal(cssClassName('Café Menü.jpg'), 'cafe-menu');
  assert.equal(cssClassName('---.png'), 'img');
  assert.equal(cssClassName('', 'icon'), 'icon');
  assert.equal(cssClassName('-dash.png'), 'dash');
});

test('uniqueNames', () => {
  assert.deepEqual(uniqueNames(['a', 'b', 'a', 'a']), ['a', 'b', 'a-2', 'a-3']);
  assert.deepEqual(uniqueNames(['a-2', 'a', 'a']), ['a-2', 'a', 'a-2-x']);
  assert.deepEqual(uniqueNames([]), []);
});

test('cleanSelector', () => {
  assert.equal(cleanSelector('  .logo  ', '.x'), '.logo');
  assert.equal(cleanSelector('.a{} \n .b', '.x'), '.a .b');
  assert.equal(cleanSelector('', '.x'), '.x');
  assert.equal(cleanSelector(undefined, '.x'), '.x');
});

test('cssSnippet with and without size', () => {
  assert.equal(
    cssSnippet(item),
    `.pixel {\n  background-image: url("${GIF}");\n  background-repeat: no-repeat;\n}`,
  );
  assert.equal(
    cssSnippet({ ...item, size: { width: 24, height: 16.5 } }, { selector: '.hero::before', includeSize: true }),
    `.hero::before {\n  background-image: url("${GIF}");\n  background-repeat: no-repeat;\n  background-size: contain;\n  width: 24px;\n  height: 16.5px;\n}`,
  );
});

test('cssSnippet escapes quotes in URL-encoded SVG data URIs', () => {
  const svg = { name: 'q.svg', dataUri: 'data:image/svg+xml,%3Ctext font-family=%22a%22 title="x"/%3E' };
  assert.match(cssSnippet(svg), /url\("data:image\/svg\+xml,%3Ctext font-family=%22a%22 title=\\"x\\"\/%3E"\)/);
});

test('htmlSnippet', () => {
  assert.equal(htmlSnippet(item), `<img src="${GIF}" alt="">`);
  assert.equal(htmlSnippet(item, { alt: 'A "tiny" <pixel>', includeSize: true }), `<img src="${GIF}" alt="A &quot;tiny&quot; &lt;pixel&gt;" width="1" height="1">`);
  assert.equal(htmlSnippet({ ...item, size: null }, { includeSize: true }), `<img src="${GIF}" alt="">`);
  const svg = { name: 's.svg', dataUri: "data:image/svg+xml,%3Csvg a='b&c'/%3E" };
  assert.equal(htmlSnippet(svg), `<img src="data:image/svg+xml,%3Csvg a='b&amp;c'/%3E" alt="">`);
});

test('markdownSnippet and jsonSnippet', () => {
  assert.equal(markdownSnippet(item, { alt: 'pixel [1x1]' }), `![pixel \\[1x1\\]](${GIF})`);
  assert.equal(markdownSnippet(item), `![](${GIF})`);
  assert.equal(jsonSnippet(item), `"${GIF}"`);
  assert.equal(JSON.parse(jsonSnippet({ name: 'x', dataUri: 'data:image/svg+xml,%3Ca b="c"/%3E' })), 'data:image/svg+xml,%3Ca b="c"/%3E');
});

test('buildSnippet covers every format', () => {
  const outputs = FORMATS.map((format) => buildSnippet(format, item, { alt: 'x', includeSize: true }));
  assert.equal(outputs[0], GIF);
  assert.equal(outputs[1], 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
  assert.match(outputs[2], /^\.pixel \{/);
  assert.match(outputs[3], /^<img /);
  assert.match(outputs[4], /^!\[x\]\(/);
  assert.match(outputs[5], /^"data:/);
  assert.equal(buildSnippet('base64', { ...item, base64: 'WRAPPED\nTEXT' }), 'WRAPPED\nTEXT');
  assert.throws(() => buildSnippet(/** @type {any} */ ('xml'), item), /Unknown format/);
});

test('batchCss makes one unique class per image', () => {
  const css = batchCss([
    { name: 'logo.png', dataUri: 'data:image/png;base64,AA==', size: { width: 2, height: 2 } },
    { name: 'logo.svg', dataUri: 'data:image/svg+xml;base64,BB==' },
    { name: '1.gif', dataUri: GIF },
  ]);
  assert.equal(
    css,
    '.logo {\n  background-image: url("data:image/png;base64,AA==");\n  background-repeat: no-repeat;\n}\n\n' +
      '.logo-2 {\n  background-image: url("data:image/svg+xml;base64,BB==");\n  background-repeat: no-repeat;\n}\n\n' +
      `.img-1 {\n  background-image: url("${GIF}");\n  background-repeat: no-repeat;\n}\n`,
  );
  assert.match(batchCss([{ name: 'a.png', dataUri: 'x', size: { width: 3, height: 4 } }], { includeSize: true }), /width: 3px;\n {2}height: 4px;/);
});

test('batchJson maps file names to data URIs', () => {
  const json = batchJson([
    { name: 'a.png', dataUri: 'data:image/png;base64,AA==' },
    { name: 'a.png', dataUri: 'data:image/png;base64,BB==' },
    { name: '', dataUri: GIF },
  ]);
  assert.deepEqual(JSON.parse(json), {
    'a.png': 'data:image/png;base64,AA==',
    'a.png-2': 'data:image/png;base64,BB==',
    image: GIF,
  });
  assert.ok(json.endsWith('}\n'));
});

test('altFromName', () => {
  assert.equal(altFromName('team-photo_2024.jpg'), 'team photo 2024');
  assert.equal(altFromName('logo@2x.png'), 'logo');
  assert.equal(altFromName('icons/arrow--right.svg'), 'arrow right');
  assert.equal(altFromName('README'), 'README');
});
