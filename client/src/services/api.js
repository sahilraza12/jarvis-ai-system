import axios from 'axios';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const API_BASE_URL = BASE_URL.endsWith('/api') ? BASE_URL : `${BASE_URL}/api`;
const LOCAL_API_BASE_URL = (import.meta.env.VITE_LOCAL_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const LOCAL_CHAT_URL = LOCAL_API_BASE_URL.endsWith('/api')
  ? `${LOCAL_API_BASE_URL}/chat`
  : `${LOCAL_API_BASE_URL}/api/chat`;

const looksLikeFastSystemCommand = (question) => /\b(?:time|date|youtube|whatsapp|drive|chrome|vscode|vs code|notepad|calculator|calc|cmd|terminal|downloads|documents|desktop|lock (?:pc|laptop|screen)|shutdown|restart)\b/i.test(question);

export const parseInstantYouTubeTarget = (question) => {
  const normalized = question.trim().toLowerCase();
  if (!normalized) return null;

  let target = normalized
    .replace(/^(?:hey\s+)?(?:jarvis\s+)?/i, '')
    .replace(/^(?:please\s+)?/i, '')
    .replace(/^(?:play|search|watch|find|bajao|chalao|lagao|dikhao)\s+/i, '')
    .replace(/\s+(?:on|in|par|pe)\s+youtube\s*$/i, '')
    .replace(/^youtube\s*(?:on|in|par|pe)?\s+/i, '')
    .replace(/\s+(?:on|in|par|pe)\s+youtube\s+/i, ' ')
    .replace(/\s+(?:search|play|karo|chalao|bajao|lagao)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!target || target === 'youtube') return null;
  return target;
};

export const parseInstantWhatsAppCommand = (question) => {
  const normalized = question.trim();
  if (!normalized) return null;

  const numberMatch = normalized.match(/(?:\+?\d[\d\s().-]{8,}\d)/);
  if (!numberMatch) return { number: null, message: null };

  let digits = numberMatch[0].replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;

  const afterNumber = normalized
    .slice(normalized.indexOf(numberMatch[0]) + numberMatch[0].length)
    .replace(/^(?:\s+(?:ko|to|par|pe|pe\s+bhejo|me|mein)\s*)/i, '')
    .replace(/^(?:\s*(?:whatsapp\s+(?:pe|par)?|message\s*(?:karo|bhejo)?|msg\s*(?:karo|bhejo)?|bhejo|bhej\s+do|send)\s*)/i, '')
    .replace(/^(?:\s*(?:ki|that|saying)\s+)/i, '')
    .replace(/[.!]+$/, '')
    .trim();

  const beforeNumber = normalized.slice(0, normalized.indexOf(numberMatch[0]))
    .replace(/^(?:hey\s+)?(?:jarvis\s+)?(?:send|message|msg|whatsapp)\s*/i, '')
    .replace(/\s+(?:that|saying|ko|to)\s*$/i, '')
    .trim();

  const message = afterNumber || (beforeNumber.length > 3 ? beforeNumber : 'Hello');
  return { number: digits, message };
};

// 1. PDF Upload API Call
export const uploadPdf = async (file) => {
  const formData = new FormData();
  formData.append('pdf', file);
  const response = await axios.post(`${API_BASE_URL}/upload-pdf`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return response.data;
};

// 2. Chat Query API Call
export const askQuestion = async (question) => {
  if (looksLikeFastSystemCommand(question) && !BASE_URL.includes('localhost')) {
    try {
      const localResponse = await axios.post(LOCAL_CHAT_URL, { question }, { timeout: 1800 });
      if (localResponse.data?.success) {
        return localResponse.data;
      }
    } catch {
      // The local desktop agent is unavailable. Continue with the cloud API.
    }
  }

  const response = await axios.post(`${API_BASE_URL}/chat`, { question }, {
    timeout: 20_000
  });
  return response.data;
};

// 3. Clear Session API Call
export const clearSession = async () => {
  const response = await axios.post(`${API_BASE_URL}/clear-session`);
  return response.data;
};

export const getInstantBrowserCommand = (question) => {
  const normalized = question.trim().toLowerCase();
  if (!normalized) return null;

  if (
    /^(?:hey\s+)?(?:jarvis\s+)?(?:what(?:'s| is)?\s+(?:the\s+)?(?:time|date)|what\s+time\s+is\s+it|current\s+(?:time|date)|tell\s+me\s+(?:the\s+)?(?:time|date)|(?:abhi\s+)?(?:time|samay|waqt)\s*(?:kitna|kya|batao|bataiye|bata|ho raha hai)?(?:\s+hai)?)$/i.test(normalized)
  ) {
    const now = new Date();
    const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const date = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    return {
      success: true,
      isCommand: true,
      answer: `Boss, the current time is ${time} and today is ${date}.`,
      sources: []
    };
  }

  if (/^(?:hey\s+)?(?:jarvis\s+)?(?:youtube|open(?:\s+)?youtube|launch(?:\s+)?youtube|start(?:\s+)?youtube)$/i.test(normalized)) {
    window.open('https://www.youtube.com', '_blank', 'noopener,noreferrer');
    return {
      success: true,
      isCommand: true,
      answer: 'Ji Boss, YouTube open kar diya hai.',
      sources: []
    };
  }

  if (/\byoutube\b/i.test(normalized) && /^(?=.*(?:play|search|watch|find|bajao|chalao|lagao|dikhao|on|in|par|pe|gaana|gana|song|music|video)).+$/i.test(normalized)) {
    const target = parseInstantYouTubeTarget(normalized);
    if (target) {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(target)}`;
      window.open(searchUrl, '_blank', 'noopener,noreferrer');
      return {
        success: true,
        isCommand: true,
        answer: `Ji Boss, YouTube par "${target}" search kar diya hai.`,
        sources: []
      };
    }
  }

  if (/^(?:hey\s+)?(?:jarvis\s+)?(?:whatsapp|open(?:\s+)?whatsapp|launch(?:\s+)?whatsapp|start(?:\s+)?whatsapp)$/i.test(normalized)) {
    window.open('https://web.whatsapp.com/', '_blank', 'noopener,noreferrer');
    return {
      success: true,
      isCommand: true,
      answer: 'Ji Boss, WhatsApp Web open kar diya hai.',
      sources: []
    };
  }

  if (/\b(?:whatsapp|message|msg|send|bhejo|bhej)\b/i.test(normalized)) {
    const whatsapp = parseInstantWhatsAppCommand(normalized);
    if (whatsapp?.number) {
      const composeUrl = `https://wa.me/${whatsapp.number}?text=${encodeURIComponent(whatsapp.message)}`;
      window.open(composeUrl, '_blank', 'noopener,noreferrer');
      return {
        success: true,
        isCommand: true,
        answer: `Boss, WhatsApp chat open kar di hai with the message "${whatsapp.message}". Message send karne ke liye WhatsApp mein confirm karna.`,
        sources: []
      };
    }
  }

  return null;
};