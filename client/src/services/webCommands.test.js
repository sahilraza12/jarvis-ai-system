import test from 'node:test';
import assert from 'node:assert/strict';

import { getGoogleSearchUrl, getInstantWebCommand } from './webCommands.js';

test('opens common web destinations from English and Hindi open commands', () => {
  assert.equal(getInstantWebCommand('open YouTube').url, 'https://www.youtube.com/');
  assert.equal(getInstantWebCommand('हे जार्विस ओपन ओपन यूट्यूब').title, 'YouTube');
  assert.equal(getInstantWebCommand('WhatsApp kholo').url, 'https://web.whatsapp.com/');
  assert.equal(getInstantWebCommand('गूगल ड्राइव खोलो').url, 'https://drive.google.com/');
});

test('does not treat search queries or local drive commands as web destinations', () => {
  assert.equal(getInstantWebCommand('गूगल क्रोम में सर्च करो शुभम गेम खेल रहा है'), null);
  assert.equal(getInstantWebCommand('open C drive'), null);
  assert.equal(getInstantWebCommand('open D drive'), null);
});

test('opens Google with the extracted query for Hindi and English search commands', () => {
  assert.equal(
    new URL(getGoogleSearchUrl('हे जार्विस गूगल क्रोम में सर्च करो शुभम गेम खेल रहा है')).searchParams.get('q'),
    'शुभम गेम खेल रहा है'
  );
  assert.equal(
    new URL(getGoogleSearchUrl('search for weather in Delhi on Google')).searchParams.get('q'),
    'weather in delhi'
  );
  assert.equal(
    new URL(getGoogleSearchUrl('Chrome mein search weather in Delhi karo')).searchParams.get('q'),
    'weather in delhi'
  );
  assert.equal(getGoogleSearchUrl('search for a video on YouTube'), null);
});
