import test from 'node:test';
import assert from 'node:assert/strict';

import { shouldHandleVoiceInput, normalizeVoiceCommand } from './voiceListener.js';

test('recognizes Jarvis wake words and direct commands', () => {
  assert.equal(shouldHandleVoiceInput('jarvis open youtube'), true);
  assert.equal(shouldHandleVoiceInput('hey jarvis play music'), true);
  assert.equal(shouldHandleVoiceInput('lock pc'), true);
  assert.equal(shouldHandleVoiceInput('youtube on karo'), true);
  assert.equal(shouldHandleVoiceInput('open c drive'), true);
  assert.equal(shouldHandleVoiceInput('whatsapp kholo'), true);
  assert.equal(shouldHandleVoiceInput('गूगल क्रोम में सर्च करो मौसम'), true);
  assert.equal(shouldHandleVoiceInput('ओपन यूट्यूब'), true);
  assert.equal(shouldHandleVoiceInput('hello there'), false);
});

test('cleans wake words from commands', () => {
  assert.equal(normalizeVoiceCommand('hey jarvis open youtube').trim(), 'open youtube');
  assert.equal(normalizeVoiceCommand('jarvis what time is it').trim(), 'what time is it');
  assert.equal(normalizeVoiceCommand('hello there').trim(), 'hello there');
});
