import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { exec, execFile, spawn } from 'child_process';
import { promisify } from 'node:util';
import { MongoClient } from 'mongodb';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { ChatGroq } from '@langchain/groq';
import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { MongoDBAtlasVectorSearch } from '@langchain/mongodb';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { createWorker } from 'tesseract.js';

// Local Modules
import { parsePhoneNumber, extractMessageAfterNumber } from './whatsapp.js';
import { startDesktopVoiceListener } from './voiceListener.js';
import { looksLikeTimeQuery, getTimeReply } from './timeUtils.js';
import { normalizeJarvisResponse, extractContextLineByNumber } from './jarvisResponseUtils.js';
import { getReplyStyle } from './languageUtils.js';
import {
  isWhatsAppCommand,
  isYouTubeOpenIntent,
  parseChunkNumber,
  parseDriveOpenIntent,
  parseGoogleSearchQuery,
  parseOpenAndReadIntent,
  parseYouTubeSearchTarget
} from './commandParser.js';
import { 
  openAnyFolderDynamic, 
  openAnyFileDynamic, 
  readLineDynamic, 
  speak 
} from './systemController.js';
import { extractExactAnswer } from './pdfDataExtractor.js';
import { extractPdfPagesWithOcr } from './pdfOcr.js';
import { searchWeb } from './webSearch.js';

// Security Validator & Windows Executor Architecture
import { validateIntent } from './executor/validator.js';
import { executeJarvisAction } from './executor/actions.js';

dotenv.config();

const app = express();
const execFileAsync = promisify(execFile);

function openWindowsUrl(url) {
  if (process.platform !== 'win32') {
    throw new Error('Opening a browser on the local PC requires the Windows JARVIS server.');
  }
  return launchWindowsProcess('rundll32.exe', ['url.dll,FileProtocolHandler', url]);
}

function launchWindowsApp(application) {
  if (process.platform !== 'win32') {
    throw new Error('Opening desktop applications requires the Windows JARVIS server.');
  }
  return launchWindowsProcess('cmd.exe', ['/d', '/c', 'start', '', application]);
}

function launchWindowsProcess(file, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

const PORT = process.env.PORT || 5000;
const GEMINI_KEY = process.env.GEMINI_API_KEY?.trim();
const GROQ_KEY = process.env.GROQ_API_KEY?.trim();

// Valid Production Model Names (Fixed gemini-3.8-flash & openai/gpt-oss-20b)
const GEMINI_MODEL_NAME = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const GROQ_MODEL_NAME = process.env.GROQ_MODEL || "openai/gpt-oss-20b";

if (!GEMINI_KEY) {
  console.error("❌ ERROR: GEMINI_API_KEY is missing in .env file!");
} else {
  console.log(`🔑 GEMINI_API_KEY Loaded! Using Model: ${GEMINI_MODEL_NAME}`);
}

if (!GROQ_KEY) {
  console.warn("⚠️ WARNING: GROQ_API_KEY is missing in .env file!");
} else {
  console.log(`🔑 GROQ_API_KEY Loaded! Using Fallback Model: ${GROQ_MODEL_NAME}`);
}

// State Management for PDF & Chat History
let lastGeminiResponse = "";
let lastPdfText = ""; 
let lastPdfChunks = []; 
let lastPdfVectors = []; // Local in-memory vector cache for instant fallback if MongoDB is offline
let activePdfName = "";
let chatHistory = []; // Stores last 5 turns for conversational continuity
let pdfRestorePromise = Promise.resolve();

const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 25 * 1024 * 1024 }
});

// ==========================================
// 1. LOCAL EMBEDDINGS & HYBRID VECTOR SEARCH
// ==========================================
class HuggingFaceLocalEmbeddings {
  constructor() {
    this.modelName = "Xenova/all-MiniLM-L6-v2";
    this.pipe = null;
    this.initPromise = null;
  }

  async init() {
    if (this.pipe) return;
    if (!this.initPromise) {
      this.initPromise = (async () => {
        console.log("⏳ Initializing Local Transformers Embedding Model (384-dim)...");
        const { pipeline } = await import('@xenova/transformers');
        this.pipe = await pipeline('feature-extraction', this.modelName);
        console.log("✅ Local Transformers Embedding Model Ready!");
      })();
    }
    await this.initPromise;
  }

  async embedDocuments(texts) {
    await this.init();
    const results = [];
    for (const text of texts) {
      const cleanText = text.replace(/\s+/g, ' ').trim();
      const output = await this.pipe(cleanText || "empty", { pooling: 'mean', normalize: true });
      results.push(Array.from(output.data));
    }
    return results;
  }

  async embedQuery(text) {
    await this.init();
    const cleanText = text.replace(/\s+/g, ' ').trim();
    const output = await this.pipe(cleanText || "empty", { pooling: 'mean', normalize: true });
    return Array.from(output.data);
  }
}

const embeddings = new HuggingFaceLocalEmbeddings();

function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * (vecB[i] || 0);
  }
  return dotProduct;
}

// Hybrid Search: Combines Vector Cosine Similarity + Exact Keyword Boost (e.g. "Experiment 1", "ANSH InfoTech")
async function searchHybridLocalMemory(query, k = 8) {
  if (!lastPdfChunks.length) return [];

  const queryLower = query.toLowerCase();
  const stopWords = new Set(['kya', 'hai', 'tha', 'the', 'how', 'what', 'who', 'where', 'when', 'why', 'is', 'are', 'in', 'on', 'of', 'to', 'for', 'and', 'the', 'ab', 'btaw', 'batao', 'isme', 'usme', 'abhi', 'jo', 'diya', 'kiya', 'isne']);
  const keywords = queryLower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !stopWords.has(w));

  let queryVector = null;
  if (lastPdfVectors.length === lastPdfChunks.length) {
    queryVector = await embeddings.embedQuery(query);
  }

  const scored = lastPdfChunks.map((chunk, idx) => {
    const contentLower = chunk.pageContent.toLowerCase();
    let score = queryVector ? cosineSimilarity(queryVector, lastPdfVectors[idx] || []) : 0;

    // Boost score if exact keywords or phrases (like "experiment 1") appear in the chunk
    for (const kw of keywords) {
      if (contentLower.includes(kw)) {
        score += 0.15;
      }
    }
    const expMatch = queryLower.match(/experiment\s*[-:#.]?\s*(\d+)/i);
    if (expMatch) {
      const expRegex = new RegExp(`experiment\\s*[-:#.]?\\s*0?${expMatch[1]}\\b`, 'i');
      if (expRegex.test(chunk.pageContent)) {
        score += 0.65; // Huge boost for exact experiment number match
      }
    }

    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k).map(item => item.chunk);
}

// ==========================================
// 2. MULTI-LAYER PDF LOADER & SMART CHUNKING
// ==========================================
async function loadPdfContent(filePath) {
  const fileName = path.basename(filePath);
  let docs = [];

  // Layer 1: Standard per-page PDFLoader
  try {
    docs = await new PDFLoader(filePath, { splitPages: true }).load();
  } catch (err) {
    console.warn(`⚠️ PDFLoader (splitPages: true) warning on ${fileName}:`, err.message);
  }

  let fullText = docs.map(doc => doc.pageContent || '').join("\n").trim();

  // Layer 2: Try single-document mode if splitPages returned empty
  if (!fullText) {
    try {
      docs = await new PDFLoader(filePath, { splitPages: false }).load();
      fullText = docs.map(doc => doc.pageContent || '').join("\n").trim();
    } catch (err) {
      console.warn(`⚠️ PDFLoader (splitPages: false) warning on ${fileName}:`, err.message);
    }
  }

  // Layer 3: OCR scanned pages and pages where text extraction found little content.
  if (docs.length === 0 || docs.some(doc => (doc.pageContent || '').trim().length < 40)) {
    try {
      docs = await extractPdfPagesWithOcr(filePath, fileName, docs);
      fullText = docs.map(doc => doc.pageContent || '').join('\n').trim();
    } catch (err) {
      console.warn(`⚠️ Local OCR could not process ${fileName}:`, err.message);
    }
  }

  if (!fullText) {
    return { fileName, text: "", chunks: [] };
  }

  const textSplitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 250,
    separators: ["\n\n", "\n", ". ", " ", ""]
  });

  const rawChunks = await textSplitter.splitDocuments(docs);

  // Enrich metadata & filter out any empty chunks
  const enrichedChunks = rawChunks
    .filter(chunk => chunk.pageContent && chunk.pageContent.trim().length > 0)
    .map((chunk, idx) => {
      const pageNum = chunk.metadata?.loc?.pageNumber || 1;
      chunk.metadata = {
        ...chunk.metadata,
        source: fileName,
        pageNumber: pageNum,
        chunkIndex: idx + 1
      };
      return chunk;
    });

  return {
    fileName,
    text: fullText,
    chunks: enrichedChunks,
  };
}

// Restores the latest PDF with extractable text, including OCR-processed scans.
async function restoreLatestUploadedPdf() {
  try {
    const pdfFiles = fs.readdirSync(uploadDir)
      .filter(fileName => fileName.toLowerCase().endsWith('.pdf'))
      .map(fileName => {
        const filePath = path.join(uploadDir, fileName);
        return { filePath, modifiedAt: fs.statSync(filePath).mtimeMs };
      })
      .sort((left, right) => right.modifiedAt - left.modifiedAt);

    for (const candidate of pdfFiles) {
      const { fileName, text, chunks } = await loadPdfContent(candidate.filePath);
      if (chunks.length > 0 && text.trim().length > 0) {
        lastPdfText = text;
        lastPdfChunks = chunks;
        activePdfName = fileName;
        lastPdfVectors = await embeddings.embedDocuments(chunks.map(c => c.pageContent));
        console.log(`📄 Restored latest valid PDF (${chunks.length} chunks): ${fileName}`);
        return;
      } else {
        console.warn(`⏭️ Skipping unreadable or empty PDF in uploads: ${path.basename(candidate.filePath)} (0 extractable chars)`);
      }
    }
  } catch (error) {
    console.warn('⚠️ Could not restore the latest uploaded PDF:', error.message);
  }
}

// ==========================================
// 3. LANGCHAIN LLM & LCEL SETUP
// ==========================================
const geminiModel = GEMINI_KEY ? new ChatGoogleGenerativeAI({
  apiKey: GEMINI_KEY,
  model: GEMINI_MODEL_NAME,
  temperature: 0.2,
  maxRetries: 1,
}) : null;

const groqModel = GROQ_KEY ? new ChatGroq({
  apiKey: GROQ_KEY,
  model: GROQ_MODEL_NAME,
  temperature: 0.2,
  maxRetries: 1,
}) : null;

const MODEL_REQUEST_TIMEOUT_MS = 15_000;
const outputParser = new StringOutputParser();

function getSafeErrorMessage(error) {
  let message = error?.message || String(error);
  for (const secret of [GEMINI_KEY, GROQ_KEY]) {
    if (secret) message = message.replaceAll(secret, '[redacted]');
  }
  return message.slice(0, 240);
}

function getProviderFailure(provider, error) {
  const status = error?.status || error?.statusCode || error?.response?.status || error?.cause?.status;
  const code = error?.code || error?.cause?.code || error?.name || 'REQUEST_FAILED';

  return {
    provider,
    status: Number.isInteger(Number(status)) ? Number(status) : null,
    code: String(code),
    detail: getSafeErrorMessage(error)
  };
}

// Try the faster Groq provider first, then fall back to Gemini.
async function invokeChainWithFallback(promptTemplate, variables) {
  const failures = [];

  if (groqModel) {
    try {
      const chain = promptTemplate.pipe(groqModel).pipe(outputParser);
      const res = await chain.invoke(variables, {
        signal: AbortSignal.timeout(MODEL_REQUEST_TIMEOUT_MS)
      });
      if (res && res.trim()) return res.trim();
    } catch (error) {
      const failure = getProviderFailure('Groq', error);
      failures.push(failure);
      console.warn(`⚠️ Groq (${GROQ_MODEL_NAME}) Error -> Switching to Gemini (${GEMINI_MODEL_NAME}):`, failure.detail);
    }
  } else {
    failures.push({ provider: 'Groq', status: null, code: 'API_KEY_MISSING' });
  }

  if (geminiModel) {
    try {
      const fallbackChain = promptTemplate.pipe(geminiModel).pipe(outputParser);
      const res = await fallbackChain.invoke(variables, {
        signal: AbortSignal.timeout(MODEL_REQUEST_TIMEOUT_MS)
      });
      if (res && res.trim()) return res.trim();
    } catch (error) {
      const failure = getProviderFailure('Gemini', error);
      failures.push(failure);
      console.error(`❌ Gemini (${GEMINI_MODEL_NAME}) Error:`, failure.detail);
    }
  } else {
    failures.push({ provider: 'Gemini', status: null, code: 'API_KEY_MISSING' });
  }

  const failure = new Error('All configured AI providers failed.');
  failure.providerFailures = failures;
  throw failure;
}

async function generateAIAnswer(promptText) {
  const simplePrompt = ChatPromptTemplate.fromMessages([["human", "{input}"]]);
  return invokeChainWithFallback(simplePrompt, { input: promptText });
}

// ==========================================
// 4. SYSTEM HELPERS & SCREEN OCR
// ==========================================
async function captureAndReadScreenLine(lineNum = 2) {
  const screenshotPath = path.join(uploadDir, 'screen_capture.png');
  const powershellCmd = `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('{PRTSC}'); Start-Sleep -Milliseconds 250; $img = [System.Windows.Forms.Clipboard]::GetImage(); if ($img) { $img.Save('${screenshotPath.replace(/\\/g, '\\\\')}', [System.Drawing.Imaging.ImageFormat]::Png) }`;

  return new Promise((resolve) => {
    exec(`powershell -Command "${powershellCmd}"`, async (error) => {
      if (error || !fs.existsSync(screenshotPath)) {
        resolve({ success: false, text: "Screen capture nahi ho paya." });
        return;
      }

      try {
        const worker = await createWorker('eng');
        const ret = await worker.recognize(screenshotPath);
        await worker.terminate();

        const lines = ret.data.text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

        if (lines.length >= lineNum) {
          resolve({ success: true, text: lines[lineNum - 1] });
        } else {
          resolve({ success: false, text: `Screen par sirf ${lines.length} lines readable mili.` });
        }
      } catch (err) {
        resolve({ success: false, text: "Text recognition me error aaya." });
      }
    });
  });
}

function parsePositionIndex(text) {
  if (text.includes('first') || text.includes('pehla') || text.includes('pehli') || text.includes('1st')) return 1;
  if (text.includes('second') || text.includes('doosra') || text.includes('dusra') || text.includes('2nd')) return 2;
  if (text.includes('third') || text.includes('teesra') || text.includes('tisra') || text.includes('3rd')) return 3;
  if (text.includes('fourth') || text.includes('chautha') || text.includes('4th')) return 4;
  if (text.includes('fifth') || text.includes('paanchwa') || text.includes('5th')) return 5;
  
  const digitMatch = text.match(/\d+/);
  return digitMatch ? parseInt(digitMatch[0], 10) : 1;
}

function mightBeSystemIntent(question) {
  return /\b(open|launch|start|kholo|chalao|chala|play|bajao|lagao|youtube|chrome|vscode|code|notepad|calculator|calc|cmd|terminal|downloads|documents|desktop|drive|lock)\b/i.test(question);
}

// Custom Fast Hardware & WhatsApp Commands
async function handleSystemCommands(userQuery) {
  const query = userQuery.toLowerCase().trim();

  if (query === 'jarvis' || query === 'hey jarvis' || query === 'ok jarvis' || query.includes('जार्विस')) {
    return { handled: true, preSpeech: "Yes Boss, boliye kya karna hai?", postSpeech: "" };
  }

  if (looksLikeTimeQuery(userQuery)) {
    return { handled: true, preSpeech: getTimeReply(), postSpeech: '' };
  }

  const applicationCommands = [
    { patterns: [/\b(?:open|launch|start)\s+(?:google\s+)?chrome\b/, /\bchrome\s+(?:kholo?|khol\s+do|open(?:\s+karke)?|chalao|chala\s+do|on\s+karo)\b/, /(?:ओपन|खोलो|खोल\s+दो)\s+(?:गूगल\s+)?क्रोम|(?:क्रोम|गूगल क्रोम)\s+(?:खोलो|खोल\s+दो|ओपन करो)/], command: 'start chrome', name: 'Chrome' },
    { patterns: [/\b(?:open|launch|start)\s+(?:vs\s*code|vscode)\b/, /\bvscode\s+(?:kholo?|khol\s+do|open|chalao|chala\s+do|on\s+karo)\b/], command: 'start code', name: 'VS Code' },
    { patterns: [/\b(?:open|launch|start)\s+(?:notepad|note\s+pad)\b/, /\bnotepad\s+(?:kholo?|khol\s+do|open|chalao|chala\s+do|on\s+karo)\b/], command: 'start notepad', name: 'Notepad' },
    { patterns: [/\b(?:open|launch|start)\s+(?:calculator|calc)\b/, /\b(?:calculator|calc)\s+(?:kholo?|khol\s+do|open|chalao|chala\s+do|on\s+karo)\b/], command: 'start calc', name: 'Calculator' },
    { patterns: [/\b(?:open|launch|start)\s+(?:command\s+prompt|cmd|terminal)\b/, /\b(?:cmd|terminal)\s+(?:kholo?|khol\s+do|open|chalao|chala\s+do|on\s+karo)\b/], command: 'start cmd', name: 'Command Prompt' },
  ];

  for (const app of applicationCommands) {
    if (app.patterns.some((pattern) => pattern.test(query))) {
      if (process.platform !== 'win32') {
        return { handled: true, preSpeech: `${app.name} kholne ke liye isi PC par Windows JARVIS server chalu karein.`, postSpeech: '' };
      }

        try {
          await launchWindowsApp(app.command.replace(/^start\s+/i, ''));
          const reply = getReplyStyle(userQuery) === 'hinglish'
            ? `Ji Boss, ${app.name} open kar diya hai.`
            : `Boss, ${app.name} is open.`;
          return { handled: true, preSpeech: reply, postSpeech: '' };
        } catch (error) {
          console.error(`Could not open ${app.name}:`, error);
          return { handled: true, preSpeech: `I could not open ${app.name}.`, postSpeech: '' };
        }
    }
  }

  if (isYouTubeOpenIntent(query)) {
    if (process.platform !== 'win32') {
      return { handled: true, preSpeech: 'YouTube opening is only available on Windows in this app.', postSpeech: '' };
    }
    try {
      await openWindowsUrl('https://www.youtube.com');
    } catch (error) {
      console.error('Could not open YouTube:', error);
      return { handled: true, preSpeech: 'YouTube open nahi ho paaya. Browser installation aur Windows server check karein.', postSpeech: '' };
    }
    return { handled: true, preSpeech: 'Ji Boss, YouTube open kar diya hai. What would you like to watch?', postSpeech: '' };
  }

  const youtubeTarget = parseYouTubeSearchTarget(userQuery);
  const youtubeMatch = query.match(/^(?:play|search|watch)\s+(.+?)\s+on\s+youtube$/i)
    || query.match(/^(?:play|search|watch|chalao|bajao|lagao|dikhao)\s+(?:on\s+)?youtube\s+(.+)$/i)
    || query.match(/^youtube\s+(?:par\s+)?(.+)$/i)
    || (youtubeTarget ? [null, youtubeTarget] : null);

  if (youtubeMatch) {
    const target = (youtubeMatch[1] || youtubeTarget || '').trim();
    if (target) {
      const result = await executeJarvisAction({ intent: 'PLAY_YOUTUBE', target });
      return { handled: true, preSpeech: result.message, postSpeech: '' };
    }
  }

  const googleSearchQuery = parseGoogleSearchQuery(userQuery);
  if (googleSearchQuery) {
    let searchPageOpened = false;
    try {
      if (process.platform === 'win32') {
        const searchUrl = new URL('https://www.google.com/search');
        searchUrl.searchParams.set('q', googleSearchQuery);
        await openWindowsUrl(searchUrl.toString());
        searchPageOpened = true;
      }
      const results = await searchWeb(googleSearchQuery);
      const reply = getReplyStyle(userQuery) === 'hinglish'
        ? `Boss, "${googleSearchQuery}" ke web search results mil gaye:\n${results.map((result, index) => `${index + 1}. ${result.title} — ${result.snippet}`).join('\n')}`
        : `Web search results for "${googleSearchQuery}":\n${results.map((result, index) => `${index + 1}. ${result.title} — ${result.snippet}`).join('\n')}`;
      return {
        handled: true,
        preSpeech: reply,
        postSpeech: '',
        sources: results.map((result, index) => ({
          id: index + 1,
          title: result.title,
          url: result.url,
          content: result.snippet,
          type: 'web'
        }))
      };
    } catch (error) {
      console.error('❌ Google search failed:', error);
      const reply = searchPageOpened
        ? getReplyStyle(userQuery) === 'hinglish'
          ? 'Google search page khol diya hai, lekin results nahi mil paaye. Internet connection check karke phir try karein.'
          : 'The Google search page opened, but I could not retrieve results. Check the internet connection and try again.'
        : process.platform !== 'win32'
          ? getReplyStyle(userQuery) === 'hinglish'
            ? 'Live search results nahi mil paaye. Internet connection check karke phir try karein.'
            : 'I could not retrieve live search results. Check the internet connection and try again.'
        : getReplyStyle(userQuery) === 'hinglish'
          ? 'Google search khol nahi paaya. Browser check karke dobara try karein.'
          : 'I could not open Google search. Please check the browser and try again.';
      return { handled: true, preSpeech: reply, postSpeech: '' };
    }
  }

  const driveLetter = parseDriveOpenIntent(userQuery);
  if (driveLetter) {
    if (process.platform !== 'win32') {
      return { handled: true, preSpeech: 'Opening drives is only available on Windows in this app.', postSpeech: '' };
    }

    const driveRoot = `${driveLetter.toUpperCase()}:\\`;
    if (!fs.existsSync(driveRoot)) {
      const reply = getReplyStyle(userQuery) === 'hinglish'
        ? `${driveLetter.toUpperCase()} drive available nahi hai, Boss.`
        : `The ${driveLetter.toUpperCase()} drive is not available.`;
      return { handled: true, preSpeech: reply, postSpeech: '' };
    }

    try {
      await launchWindowsProcess('explorer.exe', [driveRoot]);
      const reply = getReplyStyle(userQuery) === 'hinglish'
        ? `${driveLetter.toUpperCase()} drive khol diya hai, Boss.`
        : `The ${driveLetter.toUpperCase()} drive is open.`;
      return { handled: true, preSpeech: reply, postSpeech: '' };
    } catch (error) {
      console.error(`❌ Could not open ${driveLetter.toUpperCase()} drive:`, error);
      const reply = getReplyStyle(userQuery) === 'hinglish'
        ? `${driveLetter.toUpperCase()} drive khol nahi paaya.`
        : `I could not open the ${driveLetter.toUpperCase()} drive.`;
      return { handled: true, preSpeech: reply, postSpeech: '' };
    }
  }

  const openAndReadIntent = parseOpenAndReadIntent(userQuery);
  if (openAndReadIntent && openAndReadIntent.drive && openAndReadIntent.folder) {
    const driveRoot = openAndReadIntent.drive === 'd' ? 'D:\\' : openAndReadIntent.drive === 'c' ? 'C:\\' : null;
    if (driveRoot) {
      const folderTargetPath = path.join(driveRoot, openAndReadIntent.folder);
      if (fs.existsSync(folderTargetPath)) {
        try {
          await launchWindowsProcess('explorer.exe', [folderTargetPath]);
        } catch (error) {
          console.error(`Could not open folder ${folderTargetPath}:`, error);
          return { handled: true, preSpeech: `Boss, ${openAndReadIntent.folder} folder open nahi ho paaya.`, postSpeech: '' };
        }
        if (openAndReadIntent.readInside) {
          const folderItems = fs.readdirSync(folderTargetPath).slice(0, 10);
          const contentText = folderItems.length ? folderItems.join(', ') : 'folder empty hai.';
          return { handled: true, preSpeech: `Yes Boss, ${openAndReadIntent.folder} folder open kar diya hai. Inside content: ${contentText}.`, postSpeech: '' };
        }
        return { handled: true, preSpeech: `Yes Boss, ${openAndReadIntent.folder} folder open kar diya hai.`, postSpeech: '' };
      }
    }
  }

  if (query.includes('shutdown') || query.includes('band karo') || (query.includes('turn off') && query.includes('laptop'))) {
    exec('shutdown /s /t 5');
    return { handled: true, preSpeech: "Ok Boss, main laptop 5 seconds me shutdown kar raha hoon.", postSpeech: "" };
  }

  if (query.includes('restart') || query.includes('re-start')) {
    exec('shutdown /r /t 5');
    return { handled: true, preSpeech: "Ok Boss, main laptop restart kar raha hoon.", postSpeech: "" };
  }

  if (query.includes('lock pc') || query.includes('lock screen') || query.includes('lock laptop')) {
    exec('rundll32.exe user32.dll,LockWorkStation');
    return { handled: true, preSpeech: "Ok Boss, laptop screen lock kar di hai.", postSpeech: "" };
  }

  if (isWhatsAppCommand(query)) {
    const directNumber = parsePhoneNumber(query);
    const hasPersonIntent = /\b(?:ko|to)\b/.test(query);
    const isOpenOnly = (
      /^(?:(?:hey|ok|okay)\s+)?(?:jarvis\s+)?(?:whatsapp|व्हाट्सएप|व्हाट्सऐप)(?:\s+(?:open|launch|start|kholo?|khol\s+do|chalao|chala\s+do|on\s+karo|खोलो|खोल\s+दो|चालू\s+करो))?$/.test(query)
      || /\b(?:open|launch|start|khol\w*|chala\w*|on\s+karo)\b/.test(query)
      || /(?:ओपन|खोलो|खोल\s+दो|चालू\s+करो)/.test(query)
    ) && !hasPersonIntent && !directNumber;

    if (isOpenOnly) {
      try {
        await openWindowsUrl('https://web.whatsapp.com/');
        return { handled: true, preSpeech: "Yes Boss, WhatsApp Web open kar diya hai.", postSpeech: "" };
      } catch (error) {
        console.error('Could not open WhatsApp Web:', error);
        return { handled: true, preSpeech: 'WhatsApp Web open nahi ho paaya. Windows JARVIS server check karein.', postSpeech: '' };
      }
    }

    let person = "";
    let message = "Hello";

    if (directNumber) {
      person = directNumber;
      message = extractMessageAfterNumber(query);
    } else {
      const nameMatch = query.match(/([a-z0-9]+)\s+(?:ko|to)/i) || query.match(/(?:to|ko)\s+([a-z0-9]+)/i);
      if (nameMatch) {
        person = (nameMatch[1] || nameMatch[2] || "").trim();
      }

      person = person.replace(/whatsapp|message|msg|jarvis|bhej|send|karo|bolo|ki|ko|to|par|pe/gi, '').trim();

      if (query.includes('ki ')) message = query.split('ki ').slice(1).join('ki ').trim();
      else if (query.includes('bolo ')) message = query.split('bolo ').slice(1).join('bolo ').trim();
      else if (query.includes('karo ')) message = query.split('karo ').slice(1).join('karo ').trim();
      else if (query.includes('say ')) message = query.split('say ').slice(1).join('say ').trim();
      else if (query.includes('saying ')) message = query.split('saying ').slice(1).join('saying ').trim();
      else message = "Hello";
    }

    if (person && person.length > 1) {
      const displayTarget = directNumber ? person : person.charAt(0).toUpperCase() + person.slice(1);
      if (directNumber) {
        try {
          const composeUrl = `https://wa.me/${directNumber}?text=${encodeURIComponent(message)}`;
          await openWindowsUrl(composeUrl);
          return { handled: true, preSpeech: `Boss, ${displayTarget} ke liye WhatsApp chat prefilled message ke saath open kar di hai. Send confirm karna.`, postSpeech: '' };
        } catch (error) {
          console.error('Could not open WhatsApp compose:', error);
          return { handled: true, preSpeech: 'WhatsApp chat open nahi ho paayi. Windows JARVIS server aur browser check karein.', postSpeech: '' };
        }
      }

      return {
        handled: true,
        preSpeech: `Boss, "${displayTarget}" contact ko message bhejne ke liye uska country code ke saath phone number dein. Abhi kuch send nahi hua.`,
        postSpeech: ''
      };
    }
  }

  if (query.includes('screen') || (query.includes('line') && (query.includes('padho') || query.includes('read') || query.includes('samjhao')) && query.includes('screen'))) {
    const lineNum = parsePositionIndex(query);
    const screenData = await captureAndReadScreenLine(lineNum);

    if (screenData.success && screenData.text) {
      const explainPrompt = `User screen line text: "${screenData.text}". Explain this line in simple 1-2 Hinglish sentences.`;
      const explanation = await generateAIAnswer(explainPrompt);
      
      return {
        handled: true,
        preSpeech: `Yes Boss, screen par line ${lineNum} me likha hai: "${screenData.text}". Explanation: ${explanation}`,
        postSpeech: ""
      };
    } else {
      return { handled: true, preSpeech: `Boss, ${screenData.text}`, postSpeech: "" };
    }
  }

  return { handled: false };
}

// ==========================================
// 5. MONGODB & RAG VECTOR STORE
// ==========================================
const mongoUri = process.env.MONGODB_URI?.trim();
const client = mongoUri ? new MongoClient(mongoUri, { serverSelectionTimeoutMS: 10000 }) : null;
const dbName = "rag_jarvis";
const collectionName = "embeddings";

let vectorStore = null;
let mongoCollection = null;

// Route 1: PDF Document Upload (With 0-chunk Crash Protection & Local Hybrid Cache)
app.post('/api/upload-pdf', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: "Please upload a valid PDF file." });
    }

    const filePath = req.file.path;
    const { fileName, text, chunks: splitDocs } = await loadPdfContent(filePath);

    console.log(`📄 PDF Loaded (${fileName}): ${text.length} chars | ${splitDocs.length} chunks`);

    // Guard: Prevent 0-chunk crash & keep previous valid PDF intact
    if (!splitDocs.length || !text.trim()) {
      return res.status(422).json({
        success: false,
        error: `Boss, "${fileName}" se readable text extract nahi ho paya. Kripya searchable PDF ya clear scan upload karein.`
      });
    }

    // 1. Update In-Memory State & Local Vector Cache
    activePdfName = fileName;
    lastPdfText = text;
    lastPdfChunks = splitDocs;
    lastPdfVectors = await embeddings.embedDocuments(splitDocs.map(doc => doc.pageContent));

    // 2. Sync with MongoDB Atlas Vector Search ONLY when splitDocs has items
    let storedInAtlas = false;
    if (vectorStore && mongoCollection && splitDocs.length > 0) {
      try {
        await mongoCollection.deleteMany({});
        await vectorStore.addDocuments(splitDocs);
        storedInAtlas = true;
        console.log(`✅ PDF embeddings cleanly stored in MongoDB Atlas!`);
      } catch (dbErr) {
        console.warn(`⚠️ MongoDB Atlas insert failed, using Local In-Memory Vector Search instead:`, dbErr.message);
      }
    }

    res.json({ 
      success: true, 
      message: storedInAtlas 
        ? "PDF Processed and Vector Embeddings Saved in MongoDB Atlas!" 
        : "PDF Processed and Stored in Local Vector Memory!", 
      fileName,
      totalChunksStored: splitDocs.length 
    });
  } catch (error) {
    console.error("❌ PDF Upload Error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// 6. MAIN CHAT ENDPOINT (HYBRID RAG + AGENT)
// ==========================================
const intentPromptTemplate = ChatPromptTemplate.fromMessages([
  ["system", `You are an Intent Classifier for JARVIS. Analyze the user's input and return strictly valid JSON.
Available Intents:
- "OPEN_APPLICATION" (targets: chrome, vscode, notepad, calculator, cmd)
- "OPEN_FOLDER" (targets: downloads, documents, desktop, c drive, d drive)
- "PLAY_YOUTUBE" (target: song or video query to play on YouTube)
- "LOCK_PC" (target: lock pc)
- "NONE" (use for ANY general question, document/PDF question, coding query, or greeting)

Respond strictly with a single JSON object without markdown formatting:
{{"intent": "INTENT_NAME", "target": "TARGET_NAME"}}`],
  ["human", "{question}"]
]);

const ragPromptTemplate = ChatPromptTemplate.fromMessages([
  ["system", `You are J.A.R.V.I.S., the intelligent AI system created by Tony Stark.
{answerScope}

Strict Rules:
1. Follow the answer scope strictly. Do not use repetitive filler prefixes like "Ji Boss" or "Okay Boss" at the start of every sentence.
2. Match the user's language naturally: reply in English for English queries, and natural Hinglish (Latin script) for Hindi/Hinglish queries. Preferred style: {responseStyle}.
3. Keep responses concise, sharp, and accurate (1 to 3 sentences max unless detailed list/data is requested).
4. If Document Context is provided and relevant to the user's query, prioritize facts, numbers, and names directly from the Document Context.

Recent Conversation History:
{chatHistory}

Document Context ({activePdfName}):
{contextText}`],
  ["human", "{question}"]
]);

app.post('/api/chat', async (req, res) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';

  try {
    if (!question) {
      return res.status(400).json({ success: false, error: "Question parameter is required." });
    }

    console.log(`\n📩 Chat Query Received: "${question}"`);

    // --- PHASE 1: Direct System Commands (Instant OS Actions) ---
    const commandResult = await handleSystemCommands(question);
    if (commandResult && commandResult.handled) {
      return res.json({
        success: true,
        isCommand: true,
        answer: commandResult.preSpeech,
        postSpeech: commandResult.postSpeech || "",
        sourcesCount: commandResult.sources?.length || 0,
        sources: commandResult.sources || []
      });
    }

    await pdfRestorePromise;

    // --- PHASE 1B: Direct Chunk Inspection Request ---
    const requestedChunkNumber = parseChunkNumber(question);
    if (requestedChunkNumber !== null) {
      const requestedChunk = lastPdfChunks[requestedChunkNumber - 1];
      if (!requestedChunk) {
        const answer = lastPdfChunks.length
          ? `Boss, latest uploaded PDF mein chunk ${requestedChunkNumber} nahi hai. Ismein total ${lastPdfChunks.length} chunks hain.`
          : 'Boss, chunk dekhne ke liye pehle PDF upload aur process kariye.';
        return res.json({ success: true, isCommand: false, question, answer, sourcesCount: 0, sources: [] });
      }

      const chunkPrompt = `You are J.A.R.V.I.S. Explain the requested PDF chunk briefly in the user's language. Answer only from this chunk and do not invent details.\n\nChunk ${requestedChunkNumber} (Page ${requestedChunk.metadata?.pageNumber || 'N/A'}):\n${requestedChunk.pageContent}\n\nQuestion: ${question}`;
      const chunkAnswer = normalizeJarvisResponse(await generateAIAnswer(chunkPrompt));
      return res.json({
        success: true,
        isCommand: false,
        question,
        answer: chunkAnswer,
        sourcesCount: 1,
        sources: [{
          id: requestedChunkNumber,
          content: requestedChunk.pageContent,
          page: requestedChunk.metadata?.pageNumber || 'N/A',
        }],
      });
    }

    // --- PHASE 2: Conditional AI Brain Intent Classifier ---
    if (mightBeSystemIntent(question)) {
      try {
        const aiIntentRaw = await invokeChainWithFallback(intentPromptTemplate, { question });
        const cleanJsonStr = aiIntentRaw.replace(/```json|```/g, '').trim();
        const parsedIntent = JSON.parse(cleanJsonStr);
        console.log(`🧠 AI Brain Intent Decision:`, parsedIntent);

        if (parsedIntent.intent && parsedIntent.intent !== "NONE") {
          const validation = validateIntent(parsedIntent.intent, parsedIntent.target);
          if (validation.valid) {
            const executionResult = await executeJarvisAction({
              intent: parsedIntent.intent,
              target: validation.target || parsedIntent.target,
              command: validation.command,
              path: validation.path
            });

            if (executionResult.success) {
              return res.json({
                success: true,
                isCommand: true,
                answer: executionResult.message,
                sourcesCount: 0,
                sources: []
              });
            }
          }
        }
      } catch (e) {
        console.warn("⚠️ Intent classification skipped/fallback to RAG:", e.message);
      }
    }

    // --- PHASE 3: Smart Hybrid RAG Retrieval (Atlas Vector Store + Keyword-Boosted Local Memory) ---
    let contextText = "";
    let sources = [];
    const isGreetingOnly = /^(hi|hello|hey|namaste|jarvis|hi jarvis|hello jarvis|how are you|kaise ho|kya haal hai)[\s?!.]*$/i.test(question);
    const hasLoadedPdf = lastPdfChunks.length > 0 || Boolean(vectorStore);
    const explicitDocKeywords = /\b(?:pdf|document|uploaded|report|page|line|row|column|table|student|pass(?:ed)?|reappear|marks?|grades?|results?|summary|summarize|topic|chapter|syllabus|roll|sgpa|cgpa|experiment|manual|project|internship|experience|skills?)\b/i.test(question)
      || /\b(?:this|that|it|isme|usme|isne|is|es)\b.{0,30}\b(?:say|contain|mention|mean|likha|batao|btaw|kya|kiya)\b/i.test(question);

    if (hasLoadedPdf && !isGreetingOnly) {
      let relevantDocs = [];

      // 1. Get Keyword-Boosted Local Hybrid chunks first (great for exact headings like "Experiment 1")
      if (lastPdfChunks.length > 0) {
        relevantDocs = await searchHybridLocalMemory(question, 6);
      }

      // 2. Also query MongoDB Atlas Vector Store if connected & merge unique chunks
      if (vectorStore) {
        try {
          const atlasDocs = await vectorStore.similaritySearch(question, 6);
          const seenContents = new Set(relevantDocs.map(d => d.pageContent));
          for (const aDoc of atlasDocs) {
            if (!seenContents.has(aDoc.pageContent) && relevantDocs.length < 10) {
              relevantDocs.push(aDoc);
              seenContents.add(aDoc.pageContent);
            }
          }
        } catch (e) {
          console.warn("⚠️ Atlas Vector Search warning, using Local Hybrid Memory:", e.message);
        }
      }

      if (relevantDocs.length > 0) {
        contextText = relevantDocs.map((doc, idx) => {
          const page = doc.metadata?.pageNumber || doc.metadata?.loc?.pageNumber || 'N/A';
          const chunkId = doc.metadata?.chunkIndex || idx + 1;
          return `[Chunk ${chunkId} | Page ${page}]:\n${doc.pageContent}`;
        }).join("\n\n---\n\n");

        sources = relevantDocs.map((doc, idx) => ({
          id: doc.metadata?.chunkIndex || idx + 1,
          content: doc.pageContent,
          page: doc.metadata?.pageNumber || doc.metadata?.loc?.pageNumber || 'N/A'
        }));
        console.log(`🔍 Retrieved ${relevantDocs.length} relevant chunks for query (Active PDF: ${activePdfName}).`);
      }
    }

    // --- PHASE 4A: Specific Line Number Extraction ---
    if (/(line|lines|row|rows)\s+(first|second|third|fourth|fifth|\d+)/i.test(question) && contextText) {
      const lineNumberToAnswer = parsePositionIndex(question);
      const relevantLine = extractContextLineByNumber(contextText, lineNumberToAnswer);
      if (relevantLine) {
        return res.json({
          success: true,
          isCommand: false,
          question,
          answer: `Boss, line ${lineNumberToAnswer} says: ${relevantLine}`,
          sourcesCount: sources.length,
          sources
        });
      }
    }

    // --- PHASE 4B: Direct Deterministic PDF Data Extraction (Skip on simple greetings!) ---
    if (!isGreetingOnly && (explicitDocKeywords || lastPdfText) && lastPdfText.length > 0) {
      const directAnswer = extractExactAnswer(lastPdfText, question);
      if (directAnswer && directAnswer.found && directAnswer.answer) {
        console.log(`✅ Direct deterministic PDF extraction matched: "${directAnswer.answer}"`);
        return res.json({
          success: true,
          isCommand: false,
          question,
          answer: directAnswer.answer,
          sourcesCount: sources.length,
          sources,
          extractionMethod: directAnswer.method || "direct_pdf_parse"
        });
      }
    }

    // --- PHASE 5: LangChain LCEL Generation (RAG + Conversational Memory) ---
    const responseStyle = getReplyStyle(question);
    const answerScope = explicitDocKeywords
      ? contextText
        ? `The user is asking specifically about the uploaded document (${activePdfName || 'PDF'}). Answer strictly using the provided Document Context. If the exact answer is not in the context, clearly state that it is not mentioned in the document.`
        : `The user is asking specifically about the uploaded document (${activePdfName || 'PDF'}), but no relevant excerpt was retrieved. Do not answer from general knowledge; clearly say that the answer could not be found in the indexed document.`
      : contextText
        ? `You have access to excerpts from the user's uploaded document (${activePdfName}) in the Document Context. If the user's question relates to the document, answer using the Document Context. If the question is a general greeting, general knowledge, or coding question unrelated to the document, answer naturally using your general knowledge.`
        : `Answer as a general-purpose AI assistant using your knowledge.`;

    const formattedHistory = chatHistory.length
      ? chatHistory.map(turn => `User: ${turn.user}\nJARVIS: ${turn.jarvis}`).join("\n")
      : "No prior conversation.";

    const aiAnswerRaw = await invokeChainWithFallback(ragPromptTemplate, {
      answerScope,
      responseStyle,
      chatHistory: formattedHistory,
      activePdfName: activePdfName || "None",
      contextText: contextText || "No document context available.",
      question
    });

    const aiAnswer = normalizeJarvisResponse(aiAnswerRaw || '');
    lastGeminiResponse = aiAnswer;

    // Save turn in rolling memory (keep last 5 turns)
    chatHistory.push({ user: question, jarvis: aiAnswer });
    if (chatHistory.length > 5) chatHistory.shift();

    return res.json({
      success: true,
      isCommand: false,
      question,
      answer: aiAnswer,
      sourcesCount: sources.length,
      sources
    });

  } catch (error) {
    console.error("❌ Global Chat Route Error:", error);
    const providerErrors = error.providerFailures
      ?.map(({ provider, status, code, detail }) => (
        `${provider} ${status ? `HTTP ${status}` : code}${detail ? `: ${detail}` : ''}`
      ))
      .join('; ');
    return res.status(502).json({
      success: false,
      error: providerErrors
        ? `AI providers failed (${providerErrors}). Check API key, quota, network, and model access.`
        : `AI providers could not generate an answer: ${getSafeErrorMessage(error)}`
    });
  }
});

// Route 3: Clear Session
app.post('/api/clear-session', async (req, res) => {
  try {
    if (mongoCollection) {
      await mongoCollection.deleteMany({});
    }
    lastPdfText = "";
    lastPdfChunks = [];
    lastPdfVectors = [];
    activePdfName = "";
    chatHistory = [];
    console.log("🧹 Session cleared: Vector DB, Local Cache & Chat Memory Reset");
    res.json({ success: true, message: "Session cleared successfully!" });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Route 4: Status Check
app.get('/api/status', (req, res) => {
  res.json({
    status: "Online",
    system: "JARVIS AI Computer Assistant",
    primaryModel: GROQ_MODEL_NAME,
    fallbackModel: GEMINI_MODEL_NAME,
    activePdf: activePdfName || "None",
    chunksLoaded: lastPdfChunks.length,
    database: vectorStore ? "MongoDB Atlas Vector Search (Connected)" : "Local In-Memory Vector Search (Active)",
    timestamp: new Date().toISOString()
  });
});

// Restore latest valid PDF on startup
pdfRestorePromise = restoreLatestUploadedPdf();

app.listen(PORT, () => {
  console.log(`🚀 JARVIS Server running on http://localhost:${PORT}`);
  if (process.platform === 'win32') {
    startDesktopVoiceListener();
  }
});

async function initializeDatabase() {
  if (!client) {
    console.warn('⚠️ MONGODB_URI is missing. Using Local In-Memory Vector Search for PDFs.');
    return;
  }

  try {
    await client.connect();
    console.log('✅ MongoDB Connected!');

    mongoCollection = client.db(dbName).collection(collectionName);
    const indexName = 'vector_index';
    let searchIndexes = await mongoCollection.listSearchIndexes().toArray();

    if (!searchIndexes.some(index => index.name === indexName)) {
      await mongoCollection.createSearchIndex({
        name: indexName,
        type: 'vectorSearch',
        definition: {
          fields: [{
            type: 'vector',
            path: 'embedding',
            numDimensions: 384,
            similarity: 'cosine',
          }],
        },
      });
      console.log(`⏳ Atlas vector index "${indexName}" created; waiting for it to become ready...`);
    }

    const indexDeadline = Date.now() + 120000;
    let indexReady = false;
    while (Date.now() < indexDeadline) {
      searchIndexes = await mongoCollection.listSearchIndexes().toArray();
      const vectorIndex = searchIndexes.find(index => index.name === indexName);

      if (vectorIndex?.status === 'FAILED') {
        throw new Error(`Atlas vector index "${indexName}" failed to build.`);
      }
      if (vectorIndex?.status === 'READY' || vectorIndex?.queryable === true) {
        indexReady = true;
        break;
      }

      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    if (!indexReady) {
      throw new Error(`Timed out waiting for Atlas vector index "${indexName}" to become ready.`);
    }

    vectorStore = new MongoDBAtlasVectorSearch(embeddings, {
      collection: mongoCollection,
      indexName,
      textKey: "text",
      embeddingKey: "embedding",
    });

    console.log("🚀 Atlas Vector Store Ready & Initialized!");
  } catch (error) {
    console.error(`❌ Database unavailable (${error.code || error.name}): ${error.message}`);
    console.warn('⚠️ Server will automatically use Local In-Memory Vector Search for PDFs.');
  }
}

initializeDatabase();