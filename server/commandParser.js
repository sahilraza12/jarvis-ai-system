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
    .replace(/^(?:(?:hey|ok|okay|hello)\s+)?(?:jarvis|जार्विस|हे\s+जार्विस)\s*/, '')
    .replace(/[.!?]+$/, '')
    .trim();

  return /^(?:(?:(?:open|launch|start|ओपन)\s+){1,2}(?:youtube|यूट्यूब)|(?:youtube|यूट्यूब))(?:\s+(?:on|open|kholo?|khol\s+do|chalao|chala\s+do|खोलो|खोल\s+दो|चालू\s+करो))?(?:\s+(?:karo|kar\s+do|करो|कर\s+दो))?$/.test(normalized);
}

export function parseGoogleSearchQuery(text) {
  if (!text || typeof text !== 'string') return null;

  let query = text.trim()
    .replace(/^(?:(?:hey|hello)\s+)?(?:jarvis|जार्विस|हे\s+जार्विस)[\s,:!-]*/i, '')
    .trim();

  const hindiGoogleSearch = query.match(/^(?:google|गूगल)(?:\s+(?:chrome|क्रोम))?\s+(?:me|mein|में|par|pe|पर)\s+(?:(?:jaake|jake|जाकर|जाके)\s+)?(?:search|सर्च|खोजो?|खोजें)\s+(?:(?:karo|kar\s+do|करो|करें|कर\s+दो)\s+)?(.+)$/i);
  if (hindiGoogleSearch) {
    return hindiGoogleSearch[1].replace(/[.!?]+$/, '').trim() || null;
  }

  const chromeSearch = query.match(/^(?:chrome|क्रोम)\s+(?:mein|में|open\s+karke|खोलकर)\s+(?:search|सर्च)\s+(?:(?:for|karo|करो)\s+)?(.+)$/i);
  if (chromeSearch) {
    return chromeSearch[1].replace(/\s+(?:karo|kar\s+do|करो|कर\s+दो)$/i, '').trim() || null;
  }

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
    !/\b(?:open|launch|go|show|browse|khol\w*|chala\w*)\b|खोलो|खोलें|ओपन/i.test(normalized)
    || /\b(?:folder|directory|file|read|inside)\b/i.test(normalized)
  ) {
    return null;
  }

  const match = normalized.match(/\bdrive\s+([a-z])\b/i)
    || normalized.match(/\b([a-z])\s*drive\b/i)
    || normalized.match(/\b([a-z])\s*:/i);

  const hindiDriveMatch = normalized.match(/(?:ड्राइव\s*(सी|डी)|(?:^|\s)(सी|डी)\s*ड्राइव)(?:$|\s)/);
  if (!match && hindiDriveMatch) {
    return (hindiDriveMatch[1] || hindiDriveMatch[2]) === 'सी' ? 'c' : 'd';
  }

  return match ? (match[1] || match[2]).toLowerCase() : null;
}

export function isWhatsAppCommand(text) {
  if (!text || typeof text !== 'string') return false;

  const normalized = text.toLowerCase();
  if (/\bwhatsapp\b|व्हाट्स(?:एप|ऐप)/.test(normalized)) return true;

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
