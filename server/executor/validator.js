import path from 'path';

// 1. Strict Allowed Actions
export const ALLOWED_INTENTS = [
  "OPEN_APPLICATION",
  "OPEN_FOLDER",
  "LIST_FILES",
  "OPEN_FILE",
  "READ_FILE_LINES",
  "PLAY_YOUTUBE",
  "SEARCH_YOUTUBE"
];

// 2. Allowed Applications Map
export const ALLOWED_APPS = {
  chrome: 'start chrome',
  vscode: 'code',
  code: 'code',
  notepad: 'start notepad',
  calculator: 'start calc',
  calc: 'start calc',
  cmd: 'start cmd'
};

// 3. Allowed Folders Map
const USER_PROFILE = process.env.USERPROFILE || 'C:\\Users\\SAHIL';
export const ALLOWED_FOLDERS = {
  downloads: path.join(USER_PROFILE, 'Downloads'),
  documents: path.join(USER_PROFILE, 'Documents'),
  desktop: path.join(USER_PROFILE, 'Desktop'),
  c: 'C:\\',
  d: 'D:\\'
};

// Validation Function
export function validateIntent(intent, target) {
  if (!ALLOWED_INTENTS.includes(intent)) {
    return { valid: false, reason: "Unauthorized Action Intent" };
  }

  if (intent === "OPEN_APPLICATION") {
    const cleanApp = (target || '').toLowerCase().trim();
    if (ALLOWED_APPS[cleanApp]) {
      return { valid: true, command: ALLOWED_APPS[cleanApp], target: cleanApp };
    }
    return { valid: false, reason: `App '${target}' is not in allowlist.` };
  }

  if (intent === "OPEN_FOLDER") {
    const cleanFolder = (target || '').toLowerCase().trim();
    if (cleanFolder.includes('d') || cleanFolder.includes('d drive')) {
      return { valid: true, path: 'D:\\', target: 'D Drive' };
    }
    if (cleanFolder.includes('c') || cleanFolder.includes('c drive')) {
      return { valid: true, path: 'C:\\', target: 'C Drive' };
    }
    if (ALLOWED_FOLDERS[cleanFolder]) {
      return { valid: true, path: ALLOWED_FOLDERS[cleanFolder], target: cleanFolder };
    }
    return { valid: true, path: ALLOWED_FOLDERS.downloads, target: 'Downloads' };
  }

  return { valid: true };
}