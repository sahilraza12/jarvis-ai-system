import test from 'node:test';
import assert from 'node:assert/strict';

import { parseBingRssResults } from './webSearch.js';

test('parses and decodes web search result titles, links and snippets', () => {
  const results = parseBingRssResults(`
    <rss><channel>
      <item>
        <title>Delhi &amp; Weather</title>
        <link>https://example.com/weather</link>
        <description>Current &lt;strong&gt;weather&lt;/strong&gt; in Delhi.</description>
      </item>
      <item>
        <title>Second result</title>
        <link>javascript:alert(1)</link>
        <description>Not a safe link</description>
      </item>
    </channel></rss>
  `);

  assert.deepEqual(results, [{
    title: 'Delhi & Weather',
    url: 'https://example.com/weather',
    snippet: 'Current weather in Delhi.'
  }]);
});

test('limits search results and returns an empty list for invalid input', () => {
  const xml = `<rss><channel>${Array.from({ length: 4 }, (_, index) => `
    <item><title>Result ${index}</title><link>https://example.com/${index}</link><description>Summary ${index}</description></item>
  `).join('')}</channel></rss>`;

  assert.equal(parseBingRssResults(xml, 2).length, 2);
  assert.deepEqual(parseBingRssResults(''), []);
});
