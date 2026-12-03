import test from 'node:test';
import assert from 'node:assert/strict';

import { getTimeReply, looksLikeTimeQuery } from './timeUtils.js';

test('detects time and date questions', () => {
  assert.equal(looksLikeTimeQuery('jarvis what time is it'), true);
  assert.equal(looksLikeTimeQuery('what is the current time'), true);
  assert.equal(looksLikeTimeQuery('hello Jarvis time kitna ho raha hai'), true);
  assert.equal(looksLikeTimeQuery('Jarvis time kitna ho raha hai document chhodo aisi baato time kitna ho raha hai'), true);
  assert.equal(looksLikeTimeQuery('abhi kitne baje hain'), true);
  assert.equal(looksLikeTimeQuery('Jarvis abhi time batao'), true);
  assert.equal(looksLikeTimeQuery('tell me the current date'), true);
  assert.equal(looksLikeTimeQuery('hello there'), false);
  assert.equal(looksLikeTimeQuery('how can I improve my time management'), false);
});

test('returns exact current time response', () => {
  const reply = getTimeReply();
  assert.match(reply, /Boss,.*(time|Time).*(\d{1,2}:\d{2})/i);
});
