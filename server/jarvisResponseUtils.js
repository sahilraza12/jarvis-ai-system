function extractTextFromAIResponse(rawText) {
  if (!rawText) return '';

  if (typeof rawText === 'string') return rawText;

  if (Array.isArray(rawText)) {
    return rawText.map((item) => extractTextFromAIResponse(item)).filter(Boolean).join('\n');
  }

  if (typeof rawText === 'object') {
    if (typeof rawText.text === 'string' && rawText.text.trim()) return rawText.text;
    if (typeof rawText.content === 'string' && rawText.content.trim()) return rawText.content;
    if (Array.isArray(rawText.content)) return extractTextFromAIResponse(rawText.content);
    if (Array.isArray(rawText.parts)) return extractTextFromAIResponse(rawText.parts);

    const nestedValues = Object.values(rawText)
      .map((value) => extractTextFromAIResponse(value))
      .filter(Boolean);

    return nestedValues.join('\n');
  }

  return String(rawText);
}

export function normalizeJarvisResponse(rawText) {
  const text = extractTextFromAIResponse(rawText);
  let cleaned = text
    .replace(/```(?:json)?/gi, '')
    .replace(/^\s*(?:jarvis\s+response|j\.a\.r\.v\.i\.s\s+response|answer|final\s+answer|ji|ji\s+boss|ok\s+boss|okay\s+boss|hello\s+boss|sir|boss)\s*[:,-]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return 'Boss, I could not find an answer in the uploaded context.';
  }

  if (!/^boss\b/i.test(cleaned)) {
    cleaned = `Boss, ${cleaned}`;
  }

  return cleaned.replace(/\s{2,}/g, ' ').trim();
}

export function extractContextLineByNumber(contextText, lineNumber) {
  if (!contextText || !lineNumber) return null;

  const lines = contextText
    .split(/\r?\n|\.|\!|\?/)
    .map((line) => line.trim())
    .filter(Boolean);

  const targetIndex = Number(lineNumber) - 1;
  if (targetIndex < 0 || targetIndex >= lines.length) return null;

  return lines[targetIndex];
}
