import { spawn, exec } from 'child_process';
import fetch from 'node-fetch';

let isSpeaking = false;
let isProcessingApi = false;

export function shouldHandleVoiceInput(rawText) {
  if (!rawText || typeof rawText !== 'string') return false;

  const normalized = rawText.toLowerCase().trim();
  if (!normalized) return false;

  const hasWakeWord = /\b(jarvis|javis|travis|garvis|hey\s*jarvis|hello\s*jarvis|ok\s*jarvis)\b/.test(normalized);
  const hasDirectCommand = /\b(open\s+(youtube|[a-z]\s*drive|drive|notepad|chrome|cmd)|(?:youtube|whatsapp|chrome|drive\s+[a-z]|[a-z]\s*drive)\s+(?:on\s+karo|open|kholo?|khol\s+do|chalao)|lock\s+(pc|laptop|screen)|play\s+(music|song)|(?:play|search|watch|chalao|bajao|lagao)\s+.*youtube|youtube\s+(par\s+)?(play|search|watch|gaana|gana)|time\s+now|date\s+today|what\s+time|what\s+date|samay\s+(kya|batao)|aaj\s+ki\s+date)\b|(?:ओपन|खोलो|खोल\s+दो)\s+(?:यूट्यूब|व्हाट्सएप|क्रोम|गूगल ड्राइव)|गूगल\s+(?:क्रोम\s+)?में\s+(?:सर्च|खोजो)\s/.test(normalized);

  return hasWakeWord || hasDirectCommand;
}

export function normalizeVoiceCommand(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';

  const normalized = rawText.toLowerCase().trim();
  const cleaned = normalized
    .replace(/^(hello|hey|ok)\s+(jarvis|javis|travis|garvis)\s*/i, '')
    .replace(/^(jarvis|javis|travis|garvis)\s*/i, '')
    .trim();

  return cleaned || 'hello jarvis';
}

// 1. Non-blocking System Speaker Output with Proper Async Lock
export function speakNative(text) {
  if (!text) return;
  const cleanText = text.replace(/["\\`\n]/g, ' ').replace(/'/g, "''");

  isSpeaking = true; // Lock microphone input while speaking

  const psCmd = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $voice = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'hi-IN*' } | Select-Object -First 1; if ($voice) { $s.SelectVoice($voice.VoiceInfo.Name) }; $s.Speak('${cleanText}')"`;

  exec(psCmd, () => {
    setTimeout(() => {
      isSpeaking = false;
    }, 1200);
  });
}

// 2. Real-time Unbuffered Desktop Voice Listener
export function startDesktopVoiceListener() {
  if (process.platform !== 'win32') {
    console.log('🟡 Desktop voice listener is only enabled on Windows.');
    return;
  }

  console.log('🎙️ Starting Windows desktop mic listener...');

  const psScript = `
    [System.Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    Add-Type -AssemblyName System.Speech

    try {
      $recognizer = New-Object System.Speech.Recognition.SpeechRecognitionEngine
    } catch {
      Write-Host "ERROR: Failed to initialize Windows Speech Engine."
      exit
    }

    $grammar = New-Object System.Speech.Recognition.DictationGrammar
    $recognizer.LoadGrammar($grammar)

    try {
      $recognizer.SetInputToDefaultAudioDevice()
      $recognizer.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
      Write-Host "STATUS:LISTENING_READY"
      [System.Console]::Out.Flush()
    } catch {
      Write-Host "ERROR: Default Microphone not available."
      exit
    }

    Register-ObjectEvent -InputObject $recognizer -EventName "SpeechRecognized" -Action {
      $text = $Event.SourceEventArgs.Result.Text
      if ($text -and $text.Trim().Length -gt 1) {
        [System.Console]::WriteLine("RAW_VOICE:" + $text)
        [System.Console]::Out.Flush()
      }
    } | Out-Null

    while ($true) { Start-Sleep -Milliseconds 200 }
  `;

  const psProcess = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript]);

  psProcess.stdout.on('data', async (data) => {
    const output = data.toString('utf-8');
    const lines = output.split(/\r?\n/);

    for (let line of lines) {
      line = line.trim();

      if (line.includes('STATUS:LISTENING_READY')) {
        console.log('🚀 JARVIS Windows Background Mic Engine Active & Ready!');
        continue;
      }

      if (line.startsWith('RAW_VOICE:')) {
        if (isSpeaking || isProcessingApi) continue;

        const capturedSpeech = line.replace('RAW_VOICE:', '').trim().toLowerCase();
        if (!shouldHandleVoiceInput(capturedSpeech)) continue;

        isProcessingApi = true;
        console.log(`🎤 Captured Speech: "${capturedSpeech}"`);

        const queryToSend = normalizeVoiceCommand(capturedSpeech);

        try {
          const res = await fetch('http://localhost:5000/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: queryToSend })
          });

          const resData = await res.json();

          if (resData.success && resData.answer) {
            console.log(`🤖 JARVIS Output: "${resData.answer}"`);
            speakNative(resData.answer);
          }
        } catch (err) {
          console.error('❌ API Connection Error:', err.message);
        } finally {
          setTimeout(() => {
            isProcessingApi = false;
          }, 1000);
        }
      }
    }
  });

  psProcess.stderr.on('data', () => {
    // Ignore harmless PowerShell warnings.
  });

  psProcess.on('exit', () => {
    console.warn('⚠️ Listener process exited. Auto-restarting in 2s...');
    setTimeout(() => startDesktopVoiceListener(), 2000);
  });
}