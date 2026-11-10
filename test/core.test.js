import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRange, parseContentRange, resolveRanges } from '../src/index.js';

test('parseRange single range', () => {
  assert.deepEqual(parseRange('bytes=0-499'), [{ start: 0, end: 499 }]);
});

test('parseRange multiple ranges', () => {
  assert.deepEqual(parseRange('bytes=0-499,1000-1999'), [
    { start: 0, end: 499 },
    { start: 1000, end: 1999 },
  ]);
});

test('parseRange suffix range without total length', () => {
  assert.deepEqual(parseRange('bytes=-500'), [{ suffix: 500 }]);
});

test('parseRange suffix range with total length', () => {
  assert.deepEqual(parseRange('bytes=-500', 1000), [{ start: 500, end: 999 }]);
});

test('parseRange open-ended range with total length', () => {
  assert.deepEqual(parseRange('bytes=500-', 1000), [{ start: 500, end: 999 }]);
});

test('parseRange rejects malformed header', () => {
  assert.equal(parseRange('bytes=abc'), null);
  assert.equal(parseRange('bytes=0-499,'), null);
  assert.equal(parseRange('items=0-1'), null);
  assert.equal(parseRange(''), null);
});

test('parseRange rejects end before start', () => {
  assert.equal(parseRange('bytes=500-100'), null);
});

test('parseRange rejects suffix zero', () => {
  assert.equal(parseRange('bytes=-0'), null);
});

test('parseContentRange valid', () => {
  assert.deepEqual(parseContentRange('bytes 0-499/1234'), { start: 0, end: 499, total: 1234 });
});

test('parseContentRange unknown total', () => {
  assert.deepEqual(parseContentRange('bytes 0-499/*'), { start: 0, end: 499, total: null });
});

test('parseContentRange rejects invalid totals', () => {
  assert.equal(parseContentRange('bytes 0-499/abc'), null);
  assert.equal(parseContentRange('bytes 0-499/400'), null);
  assert.equal(parseContentRange('bytes 500-100/1234'), null);
});

test('resolveRanges resolves suffix and open-ended ranges', () => {
  const ranges = parseRange('bytes=-500,0-99,200-', 1000);
  assert.deepEqual(resolveRanges(ranges, 1000), [
    { start: 500, end: 999 },
    { start: 0, end: 99 },
    { start: 200, end: 999 },
  ]);
});

test('resolveRanges rejects unsatisfiable ranges', () => {
  assert.equal(resolveRanges([{ start: 2000, end: 2999 }], 1000), null);
  assert.equal(resolveRanges([{ suffix: 500 }], 0), null);
});
