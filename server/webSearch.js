function decodeXml(value) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, codePoint) => String.fromCodePoint(parseInt(codePoint, 16)))
    .replace(/&#(\d+);/g, (_, codePoint) => String.fromCodePoint(parseInt(codePoint, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function getTagValue(xml, tagName) {
  const match = xml.match(new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  if (!match) return '';

  return decodeXml(match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBingRssResults(xml, limit = 3) {
  if (typeof xml !== 'string' || !xml.trim()) return [];

  return Array.from(xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi))
    .map(([, item]) => ({
      title: getTagValue(item, 'title'),
      url: getTagValue(item, 'link'),
      snippet: getTagValue(item, 'description')
    }))
    .filter((result) => {
      try {
        return result.title && result.snippet && ['http:', 'https:'].includes(new URL(result.url).protocol);
      } catch {
        return false;
      }
    })
    .slice(0, limit);
}

export async function searchWeb(query) {
  const searchUrl = new URL('https://www.bing.com/search');
  searchUrl.searchParams.set('format', 'rss');
  searchUrl.searchParams.set('q', query);

  const response = await fetch(searchUrl, {
    headers: {
      Accept: 'application/rss+xml, application/xml;q=0.9, */*;q=0.8',
      'User-Agent': 'JARVIS Desktop Assistant'
    },
    signal: AbortSignal.timeout(10_000)
  });

  if (!response.ok) {
    throw new Error(`Web search returned HTTP ${response.status}.`);
  }

  const results = parseBingRssResults(await response.text());
  if (!results.length) {
    throw new Error('Web search returned no readable results.');
  }
  return results;
}
