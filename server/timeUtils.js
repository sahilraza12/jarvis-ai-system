export function looksLikeTimeQuery(text) {
  if (!text || typeof text !== 'string') return false;

  const value = text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
  const englishTimeQuery = /\b(?:what(?:'s| is)?\s+(?:the\s+)?time|current\s+time|time\s+is\s+it|date\s+today|today's\s+date|what\s+date)\b/;
  const hinglishTimeQuery = /\btime\b.{0,40}\b(?:kitna|kitne|kya|batao?|ho\s+raha|baj)\b|\b(?:kitna|kitne|kya)\b.{0,30}\b(?:time|samay|waqt|baj)\b|\b(?:samay|waqt)\b.{0,30}\b(?:kya|kitna|batao?|ho\s+raha)\b|\bkitne\s+baje\b/;
  return englishTimeQuery.test(value) || hinglishTimeQuery.test(value);
}

export function getTimeReply() {
  const now = new Date();
  const timeString = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const dateString = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return `Boss, the current time is ${timeString} and today is ${dateString}.`;
}
