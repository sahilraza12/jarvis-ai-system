import { exec, execFile, spawn } from 'child_process';
import YouTube from 'youtube-sr';

function openWindowsUrl(url) {
  if (process.platform !== 'win32') {
    return Promise.reject(new Error('Opening a browser requires the Windows JARVIS desktop server.'));
  }
  return launchWindowsProcess('rundll32.exe', ['url.dll,FileProtocolHandler', url]);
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

// Quick Fallback Checker for OS Level Commands
export function handleDirectSystemCommand(text) {
  const query = text.toLowerCase().trim();

  // 1. Lock PC
  if (query.includes('lock pc') || query.includes('lock laptop') || query.includes('screen lock')) {
    exec('rundll32.exe user32.dll,LockWorkStation');
    return { success: true, message: "Ji Boss, Laptop screen lock kar di hai." };
  }

  // 2. Open Drive D
  if (query.includes('drive d') || query.includes('d drive') || query.includes('open drive d')) {
    if (process.platform !== 'win32') {
      return { success: false, message: 'D Drive can only be opened by the Windows JARVIS server.' };
    }
    launchWindowsProcess('explorer.exe', ['D:\\']).catch((error) => console.error('Could not open D drive:', error));
    return { success: true, message: "Ok Boss, D Drive open kar di hai." };
  }

  // 3. Open WhatsApp
  if (query.includes('open whatsapp') || query === 'whatsapp') {
    if (process.platform !== 'win32') {
      return { success: false, message: 'WhatsApp can only be opened by the Windows JARVIS server.' };
    }
    openWindowsUrl('https://web.whatsapp.com/').catch((error) => console.error('Could not open WhatsApp:', error));
    return { success: true, message: "Ok Boss, WhatsApp open kar diya hai." };
  }

  // 4. Open YouTube Homepage
  if (query === 'open youtube' || query === 'youtube') {
    openWindowsUrl('https://www.youtube.com').catch((error) => console.error('Could not open YouTube:', error));
    return { success: true, message: "Ok Boss, YouTube open kar diya hai." };
  }

  return null;
}

export async function executeJarvisAction(intentData) {
  const { intent, target, command, path } = intentData;

  // 1. Lock PC Intent
  if (intent === "LOCK_PC" || target === "lock pc") {
    if (process.platform !== 'win32') {
      return { success: false, message: 'Locking the PC requires the Windows JARVIS desktop server.' };
    }
    return new Promise((resolve) => {
      exec('rundll32.exe user32.dll,LockWorkStation', (error) => {
        if (error) resolve({ success: false, message: 'Could not lock this PC.' });
        else resolve({ success: true, message: "Ji Boss, Laptop screen lock kar di hai." });
      });
    });
  }

  // 2. Open Application
  if (intent === "OPEN_APPLICATION" && command) {
    if (process.platform !== 'win32') {
      return { success: false, message: 'Opening desktop applications requires the Windows JARVIS desktop server.' };
    }
    return new Promise((resolve) => {
      exec(command, (error) => {
        if (error) resolve({ success: false, message: `Failed to open ${target}` });
        else resolve({ success: true, message: `Ji Boss, ${target} open kar diya hai.` });
      });
    });
  }

  // 3. Open Folder / Drive
  if (intent === "OPEN_FOLDER" && path) {
    if (process.platform !== 'win32') {
      return { success: false, message: 'Opening local drives and folders requires the Windows JARVIS desktop server.' };
    }
    try {
      await launchWindowsProcess('explorer.exe', [path]);
      return { success: true, message: `Ok Boss, ${target} open kar diya hai.` };
    } catch (error) {
      console.error(`Could not open ${target}:`, error);
      return { success: false, message: `Failed to open ${target}` };
    }
  }

  // 4. YouTube Play / Search
  if (intent === "PLAY_YOUTUBE" && target) {
    try {
      console.log(`🎵 Searching YouTube Video for: "${target}"`);
      const results = await YouTube.search(target, { limit: 1, type: 'video' });

      if (results && results.length > 0 && results[0].id) {
        const videoUrl = `https://www.youtube.com/watch?v=${results[0].id}`;
        console.log(`🚀 Playing Video Direct URL: ${videoUrl}`);
        await openWindowsUrl(videoUrl);

        return { 
          success: true, 
          message: `Ok Boss, YouTube par ${results[0].title.slice(0, 40)} play kar raha hoon.` 
        };
      }
    } catch (err) {
      console.error("❌ YouTube Search Error:", err.message);
    }

    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(target)}`;
    try {
      await openWindowsUrl(searchUrl);
      return { success: true, message: `Ok Boss, YouTube par ${target} search kar diya hai.` };
    } catch (error) {
      console.error('Could not open YouTube search:', error);
      return { success: false, message: 'Could not open YouTube. Check that the Windows JARVIS server is running.' };
    }
  }

  return { success: false, message: "No execution matching intent." };
}