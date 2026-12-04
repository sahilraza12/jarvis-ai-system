import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isWhatsAppCommand,
  isYouTubeOpenIntent,
  parseChunkNumber,
  parseDriveOpenIntent,
  parseGoogleSearchQuery,
  parseOpenAndReadIntent,
  parseYouTubeSearchTarget
} from './commandParser.js';
import { validateIntent } from './executor/validator.js';

test('extracts drive, folder and file intent from a natural command', () => {
  const result = parseOpenAndReadIntent('in drive d there is a folder name document go and open and read what is written inside it');

  assert.deepEqual(result, {
    drive: 'd',
    folder: 'document',
    action: 'open-and-read',
    readInside: true,
  });
});

test('detects direct folder read command', () => {
  const result = parseOpenAndReadIntent('open the document folder in d drive and read it');

  assert.equal(result.folder, 'document');
  assert.equal(result.action, 'open-and-read');
});

test('extracts YouTube song search targets from natural phrases', () => {
  assert.equal(parseYouTubeSearchTarget('search song in youtube'), 'song');
  assert.equal(parseYouTubeSearchTarget('play my heart on youtube'), 'my heart');
  assert.equal(parseYouTubeSearchTarget('youtube search brink of glory'), 'brink of glory');
});

test('recognizes YouTube open commands in Hinglish without treating them as searches', () => {
  assert.equal(isYouTubeOpenIntent('YouTube on karo'), true);
  assert.equal(isYouTubeOpenIntent('Jarvis YouTube kholo'), true);
  assert.equal(isYouTubeOpenIntent('open YouTube'), true);
  assert.equal(isYouTubeOpenIntent('हे जार्विस ओपन ओपन यूट्यूब'), true);
  assert.equal(isYouTubeOpenIntent('YouTube search songs'), false);
});

test('parses Google search commands in English and Hinglish', () => {
  assert.equal(parseGoogleSearchQuery('search for weather in Delhi on Google'), 'weather in Delhi');
  assert.equal(parseGoogleSearchQuery('Google me jaake cricket score search karo'), 'cricket score');
  assert.equal(parseGoogleSearchQuery('Google pe jao aur cricket score search karo'), 'cricket score');
  assert.equal(parseGoogleSearchQuery('Google search JavaScript fetch'), 'JavaScript fetch');
  assert.equal(parseGoogleSearchQuery('हे जार्विस गूगल क्रोम में सर्च करो शुभम गेम खेल रहा है'), 'शुभम गेम खेल रहा है');
  assert.equal(parseGoogleSearchQuery('Chrome mein search weather in Delhi karo'), 'weather in Delhi');
  assert.equal(parseGoogleSearchQuery('can you search Google for a YouTube video'), 'a YouTube video');
  assert.equal(parseGoogleSearchQuery('search for a video on YouTube'), null);
});

test('parses drive-open commands in English and Hinglish', () => {
  assert.equal(parseDriveOpenIntent('open D drive'), 'd');
  assert.equal(parseDriveOpenIntent('D drive kholo'), 'd');
  assert.equal(parseDriveOpenIntent('drive D open karo'), 'd');
  assert.equal(parseDriveOpenIntent('ड्राइव सी खोलो'), 'c');
  assert.equal(parseDriveOpenIntent('डी ड्राइव ओपन करो'), 'd');
  assert.equal(parseDriveOpenIntent('what is a D drive'), null);
});

test('validates drive and folder targets without confusing downloads with the D drive', () => {
  assert.equal(validateIntent('OPEN_FOLDER', 'downloads').path.endsWith('Downloads'), true);
  assert.equal(validateIntent('OPEN_FOLDER', 'c drive').path, 'C:\\');
  assert.equal(validateIntent('OPEN_FOLDER', 'd drive').path, 'D:\\');
  assert.equal(validateIntent('OPEN_FOLDER', 'unknown').valid, false);
});

test('recognizes explicit WhatsApp commands without matching ordinary Hinglish', () => {
  assert.equal(isWhatsAppCommand('media queries ko explain karo'), false);
  assert.equal(isWhatsAppCommand('Ravi ko WhatsApp message bhej do'), true);
  assert.equal(isWhatsAppCommand('send a message to Ravi'), true);
});

test('extracts numbered PDF chunk references', () => {
  assert.equal(parseChunkNumber('chunk 12 me kya hai'), 12);
  assert.equal(parseChunkNumber('explain the 12th chunk'), 12);
  assert.equal(parseChunkNumber('media queries ko explain karo'), null);
});
