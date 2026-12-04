import axios from 'axios';
import { getGoogleSearchUrl } from './webCommands.js';

export { getInstantWebCommand } from './webCommands.js';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const API_BASE_URL = BASE_URL.endsWith('/api') ? BASE_URL : `${BASE_URL}/api`;
const LOCAL_API_BASE_URL = (import.meta.env.VITE_LOCAL_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const LOCAL_CHAT_URL = LOCAL_API_BASE_URL.endsWith('/api')
  ? `${LOCAL_API_BASE_URL}/chat`
  : `${LOCAL_API_BASE_URL}/api/chat`;

const looksLikeFastSystemCommand = (question) => /\b(?:time|date|youtube|whatsapp|google|drive|chrome|vscode|vs code|notepad|calculator|calc|cmd|terminal|downloads|documents|desktop|lock (?:pc|laptop|screen)|shutdown|restart)\b|यूट्यूब|व्हाट्स(?:एप|ऐप)|गूगल|ड्राइव|क्रोम|नोटपैड|कैलकुलेटर|सी ड्राइव|डी ड्राइव|ड्राइव सी|ड्राइव डी/i.test(question);
const requiresLocalDesktop = (question) => {
  if (getGoogleSearchUrl(question)) return false;

  return /^(?:hey\s+)?(?:jarvis\s+)?(?:whatsapp|youtube)$/i.test(question.trim())
    || (
    /\b(?:[a-z]\s*drive|drive\s+[a-z]|open|launch|start|play|search|watch|find|khol\w*|chala\w*|bajao|lagao|dikhao|bhej\w*|send|message|msg|lock|shutdown|restart|on|karo|kar\s+do)\b|ओपन|खोलो|खोलें|खोल\s+दो|चालू\s+करो/i.test(question)
    && (/\b(?:drive|chrome|vscode|vs\s*code|notepad|calculator|calc|cmd|terminal|downloads|documents|desktop|whatsapp|youtube|pc|laptop|screen)\b/i.test(question)
      || /यूट्यूब|व्हाट्स(?:एप|ऐप)|ड्राइव|क्रोम|नोटपैड|कैलकुलेटर|सी ड्राइव|डी ड्राइव|ड्राइव सी|ड्राइव डी/i.test(question))
    );
};

export const parseInstantYouTubeTarget = (question) => {
  let normalized = question.trim().toLowerCase()
    .replace(/^(?:hey\s+)?(?:jarvis\s+)?/i, '')
    .replace(/^(?:please\s+)?/i, '');
  if (!normalized) return null;

  normalized = normalized.replace(/^(?:play|search|watch|find|bajao|chalao|lagao|dikhao)\s+/i, '');
  normalized = normalized.replace(/^youtube\s*(?:(?:on|in|par|pe)\s+)?/i, '');
  normalized = normalized.replace(/\s+(?:(?:on|in|par|pe)\s+)?youtube\s*$/i, '');

  const target = normalized
    .replace(/^(?:a\s+)?(?:song|gaana|gana|music|video)\s+(?:search|play|bajao|chalao|lagao)\s+/i, '')
    .replace(/^(?:search|play|watch|bajao|chalao|lagao|dikhao)\s+/i, '')
    .replace(/\s+(?:search|play|watch|bajao|chalao|lagao|karo|kar\s+do|please)(?:\s+(?:karo|kar\s+do))?\s*$/i, '')
    .replace(/\s+(?:a\s+)?(?:songs?|gaane?|gaana|gana|music|videos?)\s*$/i, '')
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
  if (digits.length < 10 || digits.length > 15) return { number: null, message: null };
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
      const localResponse = await axios.post(LOCAL_CHAT_URL, { question }, { timeout: 15_000 });
      if (localResponse.data?.success) {
        return localResponse.data;
      }
    } catch {
      if (requiresLocalDesktop(question)) {
        return {
          success: false,
          error: 'Local JARVIS server nahi mil raha. Isi PC par server start karke phir command boliye; cloud server local apps ya drives nahi khol sakta.'
        };
      }
    }

    if (requiresLocalDesktop(question)) {
      return {
        success: false,
        error: 'Yeh kaam karne ke liye isi PC par JARVIS server chalu hona chahiye. Cloud server local apps ya drives nahi khol sakta.'
      };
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

  return null;
};