export const getGoogleSearchUrl = (question) => {
  const query = question.trim().toLowerCase()
    .replace(/^(?:(?:hey|hello|हे|नमस्ते)\s+)?(?:jarvis|जार्विस)\s*/i, '')
    .trim();
  const matches = [
    query.match(/^(?:google|गूगल)(?:\s+(?:chrome|क्रोम))?\s+(?:me|mein|में|par|pe|पर)\s+(?:(?:jaake|jake|जाकर|जाके)\s+)?(?:search|सर्च|खोजो?|खोजें)\s+(?:(?:karo|kar\s+do|करो|करें|कर\s+दो)\s+)?(.+)$/i),
    query.match(/^(?:chrome|क्रोम)\s+(?:mein|में|open\s+karke|खोलकर)\s+(?:search|सर्च)\s+(?:(?:for|karo|करो)\s+)?(.+)$/i),
    query.match(/^(?:google|गूगल)(?:\s+(?:chrome|क्रोम))?\s+(?:me|mein|में|par|pe|पर)\s+(?:jaake|jake|जाकर|जाके|jao|जाओ)\s+(?:aur\s+)?(.+?)\s+(?:search|सर्च)\s+(?:karo|करो|करें)$/i),
    query.match(/^(?:search|look\s+up)\s+(?:for\s+)?(.+?)\s+(?:on|in)\s+google$/i),
    query.match(/^(?:google|गूगल)\s+search\s+(.+)$/i),
    query.match(/^(?:can\s+you\s+)?search\s+google\s+for\s+(.+)$/i)
  ];
  const searchTerm = matches.find(Boolean)?.[1]
    ?.replace(/\s+(?:karo|kar\s+do|करो|कर\s+दो)$/, '')
    .replace(/[.!?]+$/, '')
    .trim();
  if (!searchTerm) return null;

  const searchUrl = new URL('https://www.google.com/search');
  searchUrl.searchParams.set('q', searchTerm);
  return searchUrl.toString();
};

export const getInstantWebCommand = (question) => {
  const normalized = question.trim().toLowerCase()
    .replace(/^(?:(?:hey|hello|हे|नमस्ते)\s+)?(?:jarvis|जार्विस)\s*/i, '')
    .trim();
  const command = normalized.match(/^(?:(?:open|launch|start|ओपन)\s+){0,2}(youtube|यूट्यूब|whatsapp|व्हाट्सएप|व्हाट्सऐप|google\s+drive|गूगल\s+ड्राइव|drive|ड्राइव|chrome|क्रोम)(?:\s+(?:on\s+karo|kholo?|khol\s+do|chalao|open|खोलो|खोल\s+दो|चालू\s+करो))?$/i);
  if (!command) return null;

  const target = command[1];
  if (/youtube|यूट्यूब/i.test(target)) {
    return { url: 'https://www.youtube.com/', title: 'YouTube', answer: 'YouTube browser tab khol diya hai.' };
  }
  if (/whatsapp|व्हाट्स/i.test(target)) {
    return { url: 'https://web.whatsapp.com/', title: 'WhatsApp Web', answer: 'WhatsApp Web browser tab khol diya hai.' };
  }
  if (/drive|ड्राइव/i.test(target)) {
    return { url: 'https://drive.google.com/', title: 'Google Drive', answer: 'Google Drive browser tab khol diya hai.' };
  }
  return {
    url: 'https://www.google.com/',
    title: 'Google',
    answer: 'Current browser mein Google tab khol diya hai. Deployed site alag Chrome app launch nahi kar sakti.'
  };
};
