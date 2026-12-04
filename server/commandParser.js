export function parseYouTubeSearchTarget(text) {
  if (!text || typeof text !== 'string') return null;

  const normalized = text.toLowerCase().trim();
  if (!normalized || !normalized.includes('youtube')) return null;

  const youtubeIndex = normalized.indexOf('youtube');
  const beforeYoutube = normalized.slice(0, youtubeIndex).trim();
  const afterYoutube = normalized.slice(youtubeIndex + 'youtube'.length).trim();

  const candidate = [beforeYoutube, afterYoutube]
    .map((part) => part
      .replace(/^(?:play|search|watch|find|look for|search for|chalao|bajao|lagao|dikhao|dhoondo|song|music|video|gaana|gana)\s+/i, '')
      .replace(/\s+(?:on|in|for|par)\s*$/i, '')
      .replace(/^(?:on|in|for|par)\s+/i, '')
      .replace(/^(?:search|play|watch|find)\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim())
    .find((part) => part && part.length > 1 && !/^(?:youtube)$/i.test(part));

  if (!candidate) return null;
  return candidate.replace(/^(?:the|a|an)\s+/i, '').trim();
}

export function isYouTubeOpenIntent(text) {
  if (!text || typeof text !== 'string') return false;

  const normalized = text.toLowerCase().trim()
    .replace(/^(?:(?:hey|ok|okay)\s+)?(?:jarvis\s+)?/, '')
    .replace(/[.!?]+$/, '')
    .trim();

  return /^(?:(?:open|launch|start)\s+youtube|youtube)(?:\s+(?:on|open|kholo?|khol\s+do|chalao|chala\s+do))?(?:\s+(?:karo|kar\s+do))?$/.test(normalized);
}

export function parseGoogleSearchQuery(text) {
  if (!text || typeof text !== 'string') return null;

  let query = text.trim().replace(/^(?:hey\s+)?jarvis[\s,:!-]*/i, '').trim();
  if (
    !/^(?:please\s+)?(?:(?:can|could) you\s+)?(?:google|search|look\s+up)\b/i.test(query)
    || /\b(?:on|in|par|pe)\s+youtube\b/i.test(query)
  ) {
    return null;
  }

  query = query
    .replace(/^(?:please\s+)?(?:can you|could you)\s+/i, '')
    .replace(/^please\s+/i, '')
    .replace(/^\s*google\b/i, '')
    .replace(/^\s*search\b/i, '')
    .replace(/^\s*look\s+up\b/i, '')
    .replace(/^\s*google\b/i, '')
    .replace(/^\s*(?:for\s+)?/i, '')
    .replace(/^\s*(?:on|in|me|mein|par|pe)\s+/i, '')
    .replace(/^\s*(?:jaake|jake|jao(?:\s+aur)?|ja\s+kar(?:\s+aur)?)\s+/i, '')
    .replace(/\s+(?:karo|kar\s+do|kijiye|karna)\s*$/i, '')
    .replace(/\s+search\s*$/i, '')
    .replace(/\s+(?:on|in)\s+google\s*$/i, '')
    .replace(/\s+google\s*$/i, '')
    .replace(/\s+(?:please|plz)\s*$/i, '')
    .replace(/^[,:\s]+|[,:\s]+$/g, '')
    .trim();

  return query || null;
}

export function parseDriveOpenIntent(text) {
  if (!text || typeof text !== 'string') return null;

  const normalized = text.toLowerCase().trim();
  if (
    !/\b(?:open|launch|go|show|browse|khol\w*|chala\w*)\b/i.test(normalized)
    || /\b(?:folder|directory|file|read|inside)\b/i.test(normalized)
  ) {
    return null;
  }

  const match = normalized.match(/\bdrive\s+([a-z])\b/i)
    || normalized.match(/\b([a-z])\s*drive\b/i)
    || normalized.match(/\b([a-z])\s*:/i);

  return match ? (match[1] || match[2]).toLowerCase() : null;
}

export function isWhatsAppCommand(text) {
  if (!text || typeof text !== 'string') return false;

  const normalized = text.toLowerCase();
  if (/\bwhatsapp\b/.test(normalized)) return true;

  const hasMessagingAction = /\b(?:send|bhej\w*|message|msg)\b/.test(normalized);
  const hasRecipientMarker = /\b(?:to|ko)\b/.test(normalized);
  return hasMessagingAction && hasRecipientMarker;
}

export function parseChunkNumber(text) {
  if (!text || typeof text !== 'string') return null;

  const match = text.match(/\bchunk\s*(?:number|no\.?\s*)?(\d+)\b/i)
    || text.match(/\b(\d+)(?:st|nd|rd|th)\s+chunk\b/i);
  return match ? Number(match[1] || match[2]) : null;
}

export function parseOpenAndReadIntent(text) {
  if (!text || typeof text !== 'string') return null;

  const normalized = text.toLowerCase().trim();
  if (!normalized) return null;

  const driveMatch = normalized.match(/(?:in\s+)?(?:the\s+)?(?:drive\s+)?([a-z])(?:\s*drive)?/i);

  function cleanFolderCandidate(candidate) {
    if (!candidate) return null;

    const stopWords = new Set([
      'the', 'in', 'to', 'of', 'and', 'or', 'go', 'open', 'read', 'inside', 'it',
      'what', 'is', 'written', 'folder', 'directory', 'drive', 'file', 'name', 'there'
    ]);

    const words = candidate.trim().split(/\s+/).filter(Boolean);
    const cleaned = [];

    for (const word of words) {
      if (stopWords.has(word)) {
        if (cleaned.length === 0) continue;
        break;
      }
      cleaned.push(word);
    }

    const result = cleaned.join(' ');
    return result && result.length > 0 ? result : null;
  }

  const folderCandidates = [
    normalized.match(/(?:folder|directory|file)\s+(?:name\s+)?([a-z0-9_\-]+(?:\s+[a-z0-9_\-]+)*)/i),
    normalized.match(/(?:open|go\s+to|in)\s+(?:the\s+)?([a-z0-9_\-]+(?:\s+[a-z0-9_\-]+)*)?(?=\s+(?:folder|directory|drive|and|read|inside|it|$))/i),
    normalized.match(/([a-z0-9_\-]+(?:\s+[a-z0-9_\-]+)*)\s+(?:folder|directory)(?=\s+(?:in|and|read|inside|it|$))/i),
  ];

  const folderMatch = folderCandidates
    .map(match => match && match[1] ? cleanFolderCandidate(match[1]) : null)
    .filter(value => value && value.length > 0 && !/^[a-z]$/.test(value))
    .sort((a, b) => b.length - a.length)[0] ||
    folderCandidates
      .map(match => match && match[1] ? cleanFolderCandidate(match[1]) : null)
      .find(value => value && value.length > 0);

  const action = /read|open.*read|read.*inside|read.*it|read\s+what\s+is\s+written/i.test(normalized)
    ? 'open-and-read'
    : 'open';

  const readInside = /read|inside|what\s+is\s+written/i.test(normalized);

  return {
    drive: driveMatch ? driveMatch[1].toLowerCase() : null,
    folder: folderMatch ? folderMatch.replace(/\s+/g, ' ') : null,
    action,
    readInside,
  };
}
