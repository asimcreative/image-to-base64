import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DataUriError,
  buildDataUri,
  extractCandidate,
  isDataUri,
  parseDataUri,
  percentDecode,
  svgToDataUri,
} from '../js/lib/data-uri.js';
import { FIXTURES } from './fixtures.js';

const PNG_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const utf8 = (bytes) => new TextDecoder().decode(bytes);

test('parses a Base64 image data URI', () => {
  const parsed = parseDataUri(PNG_URI);
  assert.equal(parsed.mime, 'image/png');
  assert.equal(parsed.base64, true);
  assert.deepEqual(parsed.params, {});
  assert.deepEqual(parsed.bytes, FIXTURES.png1x1);
});

test('reads parameters such as charset and name', () => {
  const parsed = parseDataUri('data:Image/SVG+XML;charset=UTF-8;name="logo.svg";base64,PHN2Zy8+');
  assert.equal(parsed.mime, 'image/svg+xml');
  assert.deepEqual(parsed.params, { charset: 'UTF-8', name: 'logo.svg' });
  assert.equal(utf8(parsed.bytes), '<svg/>');
});

test('decodes percent-encoded (non-Base64) SVG data URIs', () => {
  const parsed = parseDataUri("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle fill='%2300a67d'/%3E%3C/svg%3E");
  assert.equal(parsed.base64, false);
  assert.equal(utf8(parsed.bytes), "<svg xmlns='http://www.w3.org/2000/svg'><circle fill='#00a67d'/></svg>");
});

test('decodes UTF-8 text and keeps stray percent signs', () => {
  assert.equal(utf8(parseDataUri('data:,caf%C3%A9 and café').bytes), 'café and café');
  assert.equal(utf8(percentDecode('100%')), '100%');
  assert.equal(utf8(percentDecode('%zz%41')), '%zzA');
});

test('tolerates line breaks, URL-safe characters and escapes inside Base64 payloads', () => {
  const wrapped = PNG_URI.replace('base64,', 'base64,\n').replace('AAAAN', 'AAA\n  AN');
  assert.deepEqual(parseDataUri(wrapped).bytes, FIXTURES.png1x1);
  assert.deepEqual(parseDataUri('data:image/png;base64,-_-__g').bytes, Uint8Array.from([0xfb, 0xff, 0xbf, 0xfe]));
  assert.deepEqual(parseDataUri('data:image/png;base64,%2B%2F%2B%2F%2Fg%3D%3D').bytes, Uint8Array.from([0xfb, 0xff, 0xbf, 0xfe]));
});

test('an empty media type is allowed', () => {
  const parsed = parseDataUri('data:;base64,aGk=');
  assert.equal(parsed.mime, '');
  assert.equal(utf8(parsed.bytes), 'hi');
});

test('rejects malformed data URIs', () => {
  assert.throws(() => parseDataUri('image/png;base64,abc'), DataUriError);
  assert.throws(() => parseDataUri('data:image/png;base64'), /no comma/);
  assert.throws(() => parseDataUri('data:not a type;base64,aGk='), /not a valid media type/);
  assert.throws(() => parseDataUri('data:image/png;base64,ab!c'), /not a Base64 character/);
});

test('isDataUri', () => {
  assert.equal(isDataUri(PNG_URI), true);
  assert.equal(isDataUri('  DATA:image/gif;base64,R0lG'), true);
  assert.equal(isDataUri('iVBORw0KGgo'), false);
  assert.equal(isDataUri('data:image/png'), false);
});

test('buildDataUri from bytes or Base64 text, with parameters', () => {
  assert.equal(buildDataUri('image/png', FIXTURES.png1x1), PNG_URI);
  assert.equal(buildDataUri('image/gif', 'R0lGOD'), 'data:image/gif;base64,R0lGOD');
  assert.equal(buildDataUri('image/svg+xml', 'PHN2Zy8+', { charset: 'utf-8' }), 'data:image/svg+xml;charset=utf-8;base64,PHN2Zy8+');
});

test('svgToDataUri makes a compact URL-encoded SVG that round-trips', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8">\n  <path d="M0 0h8v8z" fill="#ff0"/>\n</svg>';
  const uri = svgToDataUri(svg);
  assert.equal(
    uri,
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Cpath d='M0 0h8v8z' fill='%23ff0'/%3E%3C/svg%3E",
  );
  assert.equal(utf8(parseDataUri(uri).bytes), svg.replace(/\s+/g, ' ').replace(/> </g, '><').replace(/"/g, "'"));
});

test('svgToDataUri keeps double quotes (escaped) when the markup has apostrophes, and encodes non-ASCII', () => {
  const uri = svgToDataUri('﻿<svg><title>Asim\'s café</title><text font-family="a">{x}</text></svg>');
  assert.equal(uri, "data:image/svg+xml,%3Csvg%3E%3Ctitle%3EAsim's caf%C3%A9%3C/title%3E%3Ctext font-family=%22a%22%3E%7Bx%7D%3C/text%3E%3C/svg%3E");
  assert.equal(utf8(parseDataUri(uri).bytes), '<svg><title>Asim\'s café</title><text font-family="a">{x}</text></svg>');
});

test('extractCandidate unwraps common snippets', () => {
  const uri = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
  assert.equal(extractCandidate(uri), uri);
  assert.equal(extractCandidate(`  ${uri}\n`), uri);
  assert.equal(extractCandidate(`background-image: url("${uri}");`), uri);
  assert.equal(extractCandidate(`url('${uri}')`), uri);
  assert.equal(extractCandidate(`url(${uri})`), uri);
  assert.equal(extractCandidate(`<img src="${uri}" alt="x">`), uri);
  assert.equal(extractCandidate(`{"logo": "${uri}"}`), uri);
  assert.equal(extractCandidate(`![logo](${uri})`), uri);
  assert.equal(extractCandidate(`<${uri}>`), uri);
  assert.equal(extractCandidate(`see ${uri} here`), uri);
  assert.equal(extractCandidate(`${uri}")`), uri);
  assert.equal(extractCandidate(`${uri}';`), uri);
});

test('extractCandidate keeps brackets that belong to an URL-encoded SVG', () => {
  const uri = "data:image/svg+xml,%3Csvg%3E%3Cg transform='rotate(45)'/%3E%3C/svg%3E";
  assert.equal(extractCandidate(`url("${uri}")`), uri);
  assert.equal(extractCandidate(`url(${uri})`), uri);
  assert.equal(extractCandidate(uri), uri);
});

test('extractCandidate stops at the bracket that closes an unquoted url()', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal(extractCandidate(`.a{background:url(${png}) no-repeat;width:calc(100% - 2px)}`), png);
  assert.equal(extractCandidate(`![logo](${png}) and [a link](https://example.com)`), png);
  const svg = "data:image/svg+xml,%3Csvg%3E%3Cg transform='rotate(45)'/%3E%3C/svg%3E";
  assert.equal(extractCandidate(`.a{background:url(${svg});color:rgb(0 0 0)}`), svg);
});

test('extractCandidate undoes the slashes escaped in JSON', () => {
  const uri = 'data:image/png;base64,iVBORw0KGgo/abc=';
  const json = JSON.stringify({ logo: uri }).replaceAll('/', '\\/'); // what PHP's json_encode() writes
  assert.ok(json.includes('image\\/png'));
  assert.equal(extractCandidate(json), uri);
  assert.equal(extractCandidate(uri.replaceAll('/', '\\/')), uri);
});

test('extractCandidate trims quotes around bare Base64', () => {
  assert.equal(extractCandidate('"aGVsbG8="'), 'aGVsbG8=');
  assert.equal(extractCandidate("'aGVsbG8=',"), 'aGVsbG8=');
  assert.equal(extractCandidate('aGVs\nbG8='), 'aGVs\nbG8=');
});

test('extractCandidate keeps the comma of an empty data URI but drops list commas', () => {
  assert.equal(extractCandidate('data:image/png;base64,'), 'data:image/png;base64,');
  assert.equal(extractCandidate('data:image/gif;base64,R0lG",'), 'data:image/gif;base64,R0lG');
});
