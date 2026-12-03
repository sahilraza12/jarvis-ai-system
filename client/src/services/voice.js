export const speakJarvis = (text, gender = 'male', accent = 'foreign', callbacks = {}) => {
  stopSpeech();

  const cleanText = text.replace(/[*#_`~]/g, '').trim();
  if (!cleanText) return;

  if (!('speechSynthesis' in window)) return false;

  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.rate = 0.85;
  utterance.pitch = 0.9;
  utterance.volume = 1;
  const isHinglishText = /\b(?:hai|hain|ho|kya|kaise|nahi|karo|kar|kholo|batao|boss|aap|mera|meri)\b/i.test(cleanText);
  utterance.lang = /[\u0900-\u097f]/.test(cleanText)
    ? 'hi-IN'
    : isHinglishText || accent === 'indian' ? 'en-IN' : 'en-GB';
  utterance.onstart = callbacks.onStart;

  let hasEnded = false;
  const finishSpeech = () => {
    if (hasEnded) return;
    hasEnded = true;
    callbacks.onEnd?.();
  };
  utterance.onend = finishSpeech;
  utterance.onerror = finishSpeech;

  const voices = window.speechSynthesis.getVoices();
  const preferredByGender = gender === 'female'
    ? /female|zira|samantha|susan|hazel|victoria|aria/i
    : /male|david|george|harry|mark|john|daniel|richard|brian|paul|michael/i;

  const selectedVoice = voices.find((voice) => (
    voice.lang.toLowerCase().startsWith(utterance.lang.toLowerCase())
    && preferredByGender.test(voice.name)
  )) || voices.find((voice) => voice.lang.toLowerCase().startsWith(utterance.lang.toLowerCase()))
    || voices.find((voice) => voice.lang.startsWith('en-'))
    || voices[0];

  if (selectedVoice) utterance.voice = selectedVoice;
  window.speechSynthesis.speak(utterance);
  return true;
};

export const stopSpeech = () => {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
};

export const requestMicrophonePermission = async () => {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert('This browser does not support microphone access. Please use Chrome or Edge.');
    return false;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return true;
  } catch (error) {
    console.error('Microphone permission denied:', error);
    alert('Microphone permission is blocked. Please allow mic access for this site and click the mic again.');
    return false;
  }
};

export const listenVoice = async (onResultCallback, onEndCallback) => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert('Speech Recognition is not supported in this browser. Please use Chrome or Edge.');
    return null;
  }

  const hasPermission = await requestMicrophonePermission();
  if (!hasPermission) return null;

  const recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.lang = 'en-IN';

  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) {
        transcript += result[0].transcript.trim() + ' ';
      }
    }

    const finalTranscript = transcript.trim();
    if (finalTranscript && onResultCallback) {
      onResultCallback(finalTranscript);
    }
  };

  recognition.onerror = (event) => {
    console.error('Speech Recognition Error:', event.error);

    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      alert('Microphone permission is blocked. Please allow mic access and click the mic again.');
    }
  };

  recognition.onend = () => {
    if (onEndCallback) onEndCallback();
  };

  try {
    recognition.start();
  } catch (err) {
    console.warn('Speech recognition was already running:', err.message);
  }

  return recognition;
};