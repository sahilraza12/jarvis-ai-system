import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { exec } from 'child_process';
import path from 'path';
import fs from 'fs';

// 1. Allowed Desktop Applications Whitelist
export const ALLOWED_APPS = {
  chrome: 'start chrome',
  vscode: 'code',
  code: 'code',
  notepad: 'start notepad',
  calculator: 'start calc',
  calc: 'start calc',
  cmd: 'start cmd',
  terminal: 'start cmd'
};

// 2. Allowed Directories Whitelist for Security
const USER_PROFILE = process.env.USERPROFILE || 'C:\\Users\\SAHIL';

export const ALLOWED_FOLDERS = {
  downloads: path.join(USER_PROFILE, 'Downloads'),
  documents: path.join(USER_PROFILE, 'Documents'),
  desktop: path.join(USER_PROFILE, 'Desktop'),
  c: 'C:\\',
  cdrive: 'C:\\',
  d: 'D:\\',
  ddrive: 'D:\\'
};

// Robust Drive & Folder Path Resolver (Fixes D Drive Fallback Issue)
export function resolveFolderPath(folderInput) {
  if (!folderInput) return ALLOWED_FOLDERS.downloads;
  const clean = folderInput.toLowerCase().trim();

  // Explicit Drive Checking (Prevents Downloads Fallback)
  if (clean.includes('d drive') || clean.includes('drive d') || clean === 'd' || clean === 'd:') return 'D:\\';
  if (clean.includes('c drive') || clean.includes('drive c') || clean === 'c' || clean === 'c:') return 'C:\\';
  if (clean.includes('download')) return ALLOWED_FOLDERS.downloads;
  if (clean.includes('document')) return ALLOWED_FOLDERS.documents;
  if (clean.includes('desktop')) return ALLOWED_FOLDERS.desktop;

  const stripped = clean.replace(/drive|folder/gi, '').trim();
  if (ALLOWED_FOLDERS[stripped]) return ALLOWED_FOLDERS[stripped];

  const normalized = path.normalize(folderInput);
  if (fs.existsSync(normalized) && fs.statSync(normalized).isDirectory()) {
    return normalized;
  }
  return 'D:\\'; // Default drive fallback
}

// Helper: Find File Recursively in Safe Folders
function findFileInSafeFolders(fileName, targetDir = ALLOWED_FOLDERS.downloads) {
  try {
    if (!fs.existsSync(targetDir)) return null;
    const items = fs.readdirSync(targetDir);

    for (const item of items) {
      const fullPath = path.join(targetDir, item);
      if (item.toLowerCase() === fileName.toLowerCase() || item.toLowerCase().includes(fileName.toLowerCase())) {
        if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
          return fullPath;
        }
      }
    }
  } catch (e) {}
  return null;
}

export function validateApp(appName) {
  const cleanName = appName.toLowerCase().trim();
  return ALLOWED_APPS[cleanName] || null;
}

// TOOL 1: Open Desktop Application
export const openApplicationTool = tool(
  async ({ appName }) => {
    console.log(`🔧 Tool: openApplication -> "${appName}"`);
    const command = validateApp(appName);

    if (!command) {
      return `App '${appName}' allowed list me nahi hai.`;
    }

    return new Promise((resolve) => {
      exec(command, (error) => {
        if (error) resolve(`Failed to open ${appName}. Error: ${error.message}`);
        else resolve(`Successfully opened ${appName}.`);
      });
    });
  },
  {
    name: 'openApplication',
    description: 'Opens a specific desktop application on Windows (Chrome, VS Code, Notepad, Calculator, Cmd).',
    schema: z.object({
      appName: z.string().describe('Application name (e.g. chrome, vscode, notepad, calculator)'),
    }),
  }
);

// TOOL 2: Open System Folder / Drive
export const openFolderTool = tool(
  async ({ folderName }) => {
    console.log(`🔧 Tool: openFolder -> "${folderName}"`);
    const targetPath = resolveFolderPath(folderName);

    return new Promise((resolve) => {
      exec(`explorer "${targetPath}"`, (error) => {
        if (error) resolve(`Failed to open folder ${folderName}.`);
        else resolve(`${path.basename(targetPath) || targetPath} open kar diya hai.`);
      });
    });
  },
  {
    name: 'openFolder',
    description: 'Opens a system folder or drive (Downloads, Documents, Desktop, C Drive, D Drive).',
    schema: z.object({
      folderName: z.string().describe('Folder or drive name (e.g. downloads, desktop, c drive, d drive, drive d)'),
    }),
  }
);

// TOOL 3: List Files in Folder
export const listFilesTool = tool(
  async ({ folderName }) => {
    console.log(`🔧 Tool: listFiles -> "${folderName}"`);
    const targetPath = resolveFolderPath(folderName || 'downloads');

    try {
      const items = fs.readdirSync(targetPath);
      const filtered = items.filter(item => !item.startsWith('$') && item !== 'System Volume Information').slice(0, 15);
      return `Files inside ${path.basename(targetPath)}: ${filtered.join(', ')}`;
    } catch (err) {
      return `Folder read karne me error aaya: ${err.message}`;
    }
  },
  {
    name: 'listFiles',
    description: 'Lists files and sub-folders present inside a specified folder.',
    schema: z.object({
      folderName: z.string().optional().describe('Folder name like downloads, desktop, documents'),
    }),
  }
);

// TOOL 4: Open Specific File
export const openFileTool = tool(
  async ({ fileName, folderName }) => {
    console.log(`🔧 Tool: openFile -> "${fileName}"`);
    const targetFolder = resolveFolderPath(folderName || 'downloads');
    const filePath = findFileInSafeFolders(fileName, targetFolder) || findFileInSafeFolders(fileName, ALLOWED_FOLDERS.desktop);

    if (!filePath) {
      return `File '${fileName}' nahi mili.`;
    }

    return new Promise((resolve) => {
      exec(`start "" "${filePath}"`, (error) => {
        if (error) resolve(`Failed to open file ${fileName}.`);
        else resolve(`Successfully opened file ${path.basename(filePath)}.`);
      });
    });
  },
  {
    name: 'openFile',
    description: 'Opens a specific file present in safe user directories.',
    schema: z.object({
      fileName: z.string().describe('Name of the file to open (e.g. test.txt, report.pdf)'),
      folderName: z.string().optional().describe('Optional target folder'),
    }),
  }
);

// TOOL 5: Read Full Text File
export const readFileTool = tool(
  async ({ fileName, folderName }) => {
    console.log(`🔧 Tool: readFile -> "${fileName}"`);
    const targetFolder = resolveFolderPath(folderName || 'downloads');
    const filePath = findFileInSafeFolders(fileName, targetFolder) || findFileInSafeFolders(fileName, ALLOWED_FOLDERS.desktop);

    if (!filePath) return `File '${fileName}' nahi mili.`;

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const truncated = content.length > 1500 ? content.slice(0, 1500) + '...' : content;
      return `File content of ${path.basename(filePath)}:\n${truncated}`;
    } catch (err) {
      return `File read karne me error aaya: ${err.message}`;
    }
  },
  {
    name: 'readFile',
    description: 'Reads and returns the contents of a text file.',
    schema: z.object({
      fileName: z.string().describe('Name of text file to read'),
      folderName: z.string().optional().describe('Optional target folder'),
    }),
  }
);

// TOOL 6: Read First N Lines of File
export const readFirstLinesTool = tool(
  async ({ fileName, lineCount }) => {
    console.log(`🔧 Tool: readFirstLines -> "${fileName}" (Lines: ${lineCount})`);
    const filePath = findFileInSafeFolders(fileName, ALLOWED_FOLDERS.downloads) || findFileInSafeFolders(fileName, ALLOWED_FOLDERS.desktop);

    if (!filePath) return `File '${fileName}' nahi mili.`;

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      const extracted = lines.slice(0, lineCount || 3).join('. ');
      return `First ${lineCount || 3} lines of ${path.basename(filePath)}: ${extracted}`;
    } catch (err) {
      return `File lines read karne me error aaya.`;
    }
  },
  {
    name: 'readFirstLines',
    description: 'Reads the first N lines of a specific text file.',
    schema: z.object({
      fileName: z.string().describe('Name of text file'),
      lineCount: z.number().default(3).describe('Number of lines to read from top'),
    }),
  }
);

// TOOL 7: Create Folder
export const createFolderTool = tool(
  async ({ folderName, location }) => {
    console.log(`🔧 Tool: createFolder -> "${folderName}"`);
    const parentDir = resolveFolderPath(location || 'desktop');
    const newFolderPath = path.join(parentDir, folderName);

    try {
      if (!fs.existsSync(newFolderPath)) {
        fs.mkdirSync(newFolderPath, { recursive: true });
        return `Folder '${folderName}' successfully create ho gaya hai.`;
      }
      return `Folder '${folderName}' pehle se maujood hai.`;
    } catch (err) {
      return `Folder create karne me error aaya: ${err.message}`;
    }
  },
  {
    name: 'createFolder',
    description: 'Creates a new directory inside Desktop or Downloads.',
    schema: z.object({
      folderName: z.string().describe('Name of new folder'),
      location: z.string().optional().describe('Target parent location (desktop, downloads)'),
    }),
  }
);

// TOOL 8: Create Text File
export const createTextFileTool = tool(
  async ({ fileName, content, location }) => {
    console.log(`🔧 Tool: createTextFile -> "${fileName}"`);
    const parentDir = resolveFolderPath(location || 'desktop');
    const filePath = path.join(parentDir, fileName.endsWith('.txt') ? fileName : `${fileName}.txt`);

    try {
      fs.writeFileSync(filePath, content || 'Created by JARVIS', 'utf-8');
      return `Text file '${path.basename(filePath)}' create ho gayi hai.`;
    } catch (err) {
      return `File create karne me error aaya: ${err.message}`;
    }
  },
  {
    name: 'createTextFile',
    description: 'Creates a new text file with provided text content.',
    schema: z.object({
      fileName: z.string().describe('File name (e.g. notes.txt)'),
      content: z.string().optional().default('Created by JARVIS').describe('Content of file'),
      location: z.string().optional().describe('Target location (desktop, downloads)'),
    }),
  }
);