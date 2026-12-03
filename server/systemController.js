import { exec } from 'child_process';
import fs from 'fs';
import path from 'path';

export function speak(text) {
  console.log(`🤖 JARVIS: ${text}`);
}

// System Drives for Search
const SEARCH_ROOTS = [
  'D:\\',
  'C:\\',
  path.join(process.env.USERPROFILE || 'C:\\Users\\SAHIL', 'Desktop'),
  path.join(process.env.USERPROFILE || 'C:\\Users\\SAHIL', 'Downloads'),
  path.join(process.env.USERPROFILE || 'C:\\Users\\SAHIL', 'Documents')
];

// Recursive Deep File/Folder Finder
function findPathRecursively(targetName, currentDir, isDirectory = true, maxDepth = 3, currentDepth = 0) {
  if (currentDepth > maxDepth || !fs.existsSync(currentDir)) return null;

  try {
    const items = fs.readdirSync(currentDir);

    for (const item of items) {
      if (item.startsWith('$') || item === 'node_modules' || item === 'System Volume Information') continue;

      const fullPath = path.join(currentDir, item);
      const stat = fs.statSync(fullPath);

      if (isDirectory && stat.isDirectory() && item.toLowerCase().includes(targetName.toLowerCase())) {
        return fullPath;
      } else if (!isDirectory && stat.isFile() && item.toLowerCase().includes(targetName.toLowerCase())) {
        return fullPath;
      }

      if (stat.isDirectory()) {
        const found = findPathRecursively(targetName, fullPath, isDirectory, maxDepth, currentDepth + 1);
        if (found) return found;
      }
    }
  } catch (err) {}
  return null;
}

// 1. Open Any Folder on Any Drive
export function openAnyFolderDynamic(folderName) {
  let foundPath = null;
  for (const root of SEARCH_ROOTS) {
    foundPath = findPathRecursively(folderName, root, true);
    if (foundPath) break;
  }

  if (foundPath) {
    exec(`explorer "${foundPath}"`);
    speak(`Boss, ${path.basename(foundPath)} folder open kar diya hai.`);
  } else {
    // Drive Root Check (e.g. "D drive", "C drive")
    if (folderName.toLowerCase().includes('d')) {
      exec(`explorer "D:\\"`);
      speak("Boss, D Drive open kar di hai.");
    } else if (folderName.toLowerCase().includes('c')) {
      exec(`explorer "C:\\"`);
      speak("Boss, C Drive open kar di hai.");
    } else {
      speak(`Boss, ${folderName} naam ka folder poore system me nahi mila.`);
    }
  }
}

// 2. Open Any File or App
export function openAnyFileDynamic(fileName) {
  let foundPath = null;
  for (const root of SEARCH_ROOTS) {
    foundPath = findPathRecursively(fileName, root, false);
    if (foundPath) break;
  }

  if (foundPath) {
    exec(`start "" "${foundPath}"`);
    speak(`Boss, ${path.basename(foundPath)} file open kar di hai.`);
  } else {
    speak(`Boss, ${fileName} file nahi mili.`);
  }
}

// 3. Read Line N of Any File
export function readLineDynamic(fileName, lineNumber = 1) {
  let foundPath = null;
  for (const root of SEARCH_ROOTS) {
    foundPath = findPathRecursively(fileName, root, false);
    if (foundPath) break;
  }

  if (foundPath) {
    try {
      const content = fs.readFileSync(foundPath, 'utf-8');
      const lines = content.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length >= lineNumber) {
        speak(`Boss, line ${lineNumber} me likha hai: ${lines[lineNumber - 1]}`);
      } else {
        speak(`Boss, is file me sirf ${lines.length} lines hain.`);
      }
    } catch (err) {
      speak("Boss, file read karne me error aaya.");
    }
  } else {
    speak(`Boss, ${fileName} file nahi mili.`);
  }
}