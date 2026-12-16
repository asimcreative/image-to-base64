import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  Base64Error,
  decodeBase64,
  decodedLength,
  encodeBase64,
  encodedLength,
  isBase64,
  normalizeBase64,
  wrapLines,
} from '../js/lib/base64.js';

const text = (s) => new TextEncoder().encode(s);

/** Deterministic pseudo-random bytes so failures are reproducible. */
function bytes(length, seed = 1) {
  const out = new Uint8Array(length);
  let x = seed;
  for (let i = 0; i < length; i++) {
    x = (x * 1103515245 + 12345) >>> 0;
    out[i] = x >>> 24;
  }
  return out;
}

test('RFC 4648 test vectors', () => {
  const vectors = [
    ['', ''],
    ['f', 'Zg=='],
    ['fo', 'Zm8='],
    ['foo', 'Zm9v'],
    ['foob', 'Zm9vYg=='],
    ['fooba', 'Zm9vYmE='],
    ['foobar', 'Zm9vYmFy'],
  ];
  for (const [plain, encoded] of vectors) {
    assert.equal(encodeBase64(text(plain)), encoded);
    if (encoded) assert.deepEqual(decodeBase64(encoded), text(plain));
  }
});

test('matches Node Buffer for every length from 0 to 300', () => {
  for (let n = 0; n <= 300; n++) {
    const data = bytes(n, n + 7);
    const expected = Buffer.from(data).toString('base64');
    assert.equal(encodeBase64(data), expected, `length ${n}`);
    if (n > 0) assert.deepEqual(decodeBase64(expected), data, `length ${n}`);
  }
});

test('handles every byte value, including the ones btoa cannot take as text', () => {
  const all = Uint8Array.from({ length: 256 }, (_, i) => i);
  const encoded = encodeBase64(all);
  assert.equal(encoded, Buffer.from(all).toString('base64'));
  assert.deepEqual(decodeBase64(encoded), all);
});

test('encodes large input across chunk boundaries', () => {
  const data = bytes(300_001, 42);
  const encoded = encodeBase64(data);
  assert.equal(encoded, Buffer.from(data).toString('base64'));
  assert.deepEqual(decodeBase64(encoded), data);
});

test('accepts an ArrayBuffer', () => {
  assert.equal(encodeBase64(text('hi').buffer), 'aGk=');
});

test('URL-safe output uses - and _ and drops padding by default', () => {
  const data = Uint8Array.from([0xfb, 0xff, 0xbf, 0xfe]);
  assert.equal(encodeBase64(data), '+/+//g==');
  assert.equal(encodeBase64(data, { urlSafe: true }), '-_-__g');
  assert.equal(encodeBase64(data, { urlSafe: true, pad: true }), '-_-__g==');
  assert.equal(encodeBase64(data, { pad: false }), '+/+//g');
});

test('wraps lines at the requested width', () => {
  const data = bytes(120);
  const wrapped = encodeBase64(data, { lineLength: 76 });
  const lines = wrapped.split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].length, 76);
  assert.equal(lines.join(''), Buffer.from(data).toString('base64'));
  assert.equal(wrapLines('abcdef', 2, '\r\n'), 'ab\r\ncd\r\nef');
  assert.equal(wrapLines('abc', 0), 'abc');
});

test('decodes text with whitespace and line breaks', () => {
  assert.deepEqual(decodeBase64(' Zm9v\r\nYmFy \n'), text('foobar'));
  assert.deepEqual(decodeBase64('Zm9v\tYg=\n='), text('foob'));
});

test('decodes the URL-safe alphabet and missing padding', () => {
  assert.deepEqual(decodeBase64('-_-__g'), Uint8Array.from([0xfb, 0xff, 0xbf, 0xfe]));
  assert.deepEqual(decodeBase64('Zg'), text('f'));
  assert.deepEqual(decodeBase64('Zm8'), text('fo'));
});

test('normalizeBase64 reports what it fixed', () => {
  assert.deepEqual(normalizeBase64('Zm9v'), { value: 'Zm9v', whitespace: false, urlSafe: false, padding: false });
  assert.deepEqual(normalizeBase64('Zm 8'), { value: 'Zm8=', whitespace: true, urlSafe: false, padding: true });
  assert.deepEqual(normalizeBase64('-_8'), { value: '+/8=', whitespace: false, urlSafe: true, padding: true });
});

test('points at the first invalid character', () => {
  assert.throws(() => decodeBase64('Zm9v!mFy'), (error) => {
    assert.ok(error instanceof Base64Error);
    assert.equal(error.position, 4);
    assert.match(error.message, /"!" is not a Base64 character \(position 5\)/);
    return true;
  });
  assert.throws(() => decodeBase64('Zm9vé'), /"é" is not a Base64 character/);
});

test('rejects padding in the middle, too much padding and impossible lengths', () => {
  assert.throws(() => decodeBase64('Zg==Zg=='), /Padding "=" can only appear at the end \(position 3\)/);
  assert.throws(() => decodeBase64('Zm9v='), /at most 0 fit/);
  assert.throws(() => decodeBase64('Zm8=='), /at most 1 fit/);
  assert.throws(() => decodeBase64('Zm9vY'), /cut short/);
  assert.throws(() => decodeBase64(''), /no Base64 data/);
  assert.throws(() => decodeBase64(' \n == '), /no Base64 data/);
});

test('isBase64', () => {
  assert.equal(isBase64('Zm9vYmFy'), true);
  assert.equal(isBase64('Zm9v YmE'), true);
  assert.equal(isBase64('hello world!'), false);
  assert.equal(isBase64(''), false);
});

test('length helpers', () => {
  assert.equal(encodedLength(0), 0);
  assert.equal(encodedLength(1), 4);
  assert.equal(encodedLength(3), 4);
  assert.equal(encodedLength(4), 8);
  assert.equal(encodedLength(1, false), 2);
  assert.equal(encodedLength(2, false), 3);
  assert.equal(encodedLength(1000), Buffer.from(bytes(1000)).toString('base64').length);
  assert.equal(decodedLength(''), 0);
  assert.equal(decodedLength('Zg=='), 1);
  assert.equal(decodedLength('Zm8='), 2);
  assert.equal(decodedLength('Zm9v'), 3);
});
