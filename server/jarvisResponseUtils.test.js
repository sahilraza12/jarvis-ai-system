import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeJarvisResponse } from './jarvisResponseUtils.js';

test('normalizeJarvisResponse handles model object content arrays', () => {
  const result = normalizeJarvisResponse([
    { type: 'text', text: 'Sure, the answer is 42.' }
  ]);

  assert.equal(result, 'Boss, Sure, the answer is 42.');
});

test('normalizeJarvisResponse preserves a normal string response', () => {
  const result = normalizeJarvisResponse('JARVIS Response: The report says 5 students passed.');

  assert.equal(result, 'Boss, The report says 5 students passed.');
});
