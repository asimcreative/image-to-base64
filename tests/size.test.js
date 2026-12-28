import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeStats, formatBytes, formatCount, inlineAdvice } from '../js/lib/size.js';

test('formatBytes', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1023), '1023 B');
  assert.equal(formatBytes(1024), '1 KB');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(15_360), '15 KB');
  assert.equal(formatBytes(153_600), '150 KB');
  assert.equal(formatBytes(2_359_296), '2.25 MB');
  assert.equal(formatBytes(5 * 1024 ** 3), '5 GB');
  assert.equal(formatBytes(1024 ** 2 - 1), '1 MB');
  assert.equal(formatBytes(1024 ** 3 - 1), '1 GB');
  assert.equal(formatBytes(1024 ** 2 - 1024), '1023 KB');
  assert.equal(formatBytes(-1), '0 B');
  assert.equal(formatBytes(Number.NaN), '0 B');
});

test('formatCount', () => {
  assert.equal(formatCount(0), '0');
  assert.equal(formatCount(999), '999');
  assert.equal(formatCount(1000), '1,000');
  assert.equal(formatCount(1234567), '1,234,567');
});

test('encodeStats: Base64 is 4/3 of the original plus the data URI prefix', () => {
  assert.deepEqual(encodeStats(3000, 'image/png'), {
    bytes: 3000,
    base64Length: 4000,
    dataUriLength: 4022,
    extraBytes: 1022,
    overheadPercent: 34.1,
  });
  assert.deepEqual(encodeStats(1, 'image/gif'), {
    bytes: 1,
    base64Length: 4,
    dataUriLength: 26,
    extraBytes: 25,
    overheadPercent: 2500,
  });
  assert.equal(encodeStats(0, 'image/png').overheadPercent, 0);
  assert.equal(encodeStats(300_000, 'image/jpeg').base64Length, 400_000);
});

test('inlineAdvice levels', () => {
  assert.equal(inlineAdvice(1000).level, 'good');
  assert.equal(inlineAdvice(4096).level, 'good');
  assert.equal(inlineAdvice(4097).level, 'ok');
  assert.equal(inlineAdvice(20 * 1024).level, 'ok');
  assert.equal(inlineAdvice(20 * 1024 + 1).level, 'large');
  assert.match(inlineAdvice(100_000).message, /cannot be cached separately/);
});

test('encodeStats accepts the real length of a URL-encoded data URI', () => {
  const stats = encodeStats(200, 'image/svg+xml', 180);
  assert.equal(stats.dataUriLength, 180);
  assert.equal(stats.extraBytes, -20);
  assert.equal(stats.overheadPercent, -10);
  assert.equal(stats.base64Length, 268);
});
