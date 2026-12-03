import test from 'node:test';
import assert from 'node:assert/strict';
import { getReplyStyle } from './languageUtils.js';

test('detects Hinglish command wording', () => {
  assert.equal(getReplyStyle('D drive kholo'), 'hinglish');
  assert.equal(getReplyStyle('Google me jaake cricket score search karo'), 'hinglish');
});

test('detects Hindi script and preserves English replies', () => {
  assert.equal(getReplyStyle('नमस्ते, कैसे हो?'), 'hinglish');
  assert.equal(getReplyStyle('Open the D drive'), 'english');
});
