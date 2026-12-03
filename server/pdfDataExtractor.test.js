import test from 'node:test';
import assert from 'node:assert/strict';
import { extractExactAnswer, extractPassCount, extractReappearCount } from './pdfDataExtractor.js';

test('extracts count-first pass totals without hard-coded exclusions', () => {
  assert.equal(extractPassCount('201 pass'), 201);
});

test('preserves a zero pass count in direct answers', () => {
  const result = extractExactAnswer('Pass: 0', 'How many students passed?');

  assert.equal(result.found, true);
  assert.equal(result.answer, 'Boss, 0 students passed.');
});

test('preserves a zero reappear count', () => {
  const result = extractReappearCount('Reappear: 0');

  assert.deepEqual(result, { count: 0, source: 'structured_pattern' });
  assert.equal(extractExactAnswer('Reappear: 0', 'How many students reappear?').answer, 'Boss, 0 students got reappear.');
});
