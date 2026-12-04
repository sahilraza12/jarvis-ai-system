import React, { useState, useEffect, useRef } from 'react';
import PdfUpload from './components/pdfUpload';
import ChatWindow from './components/ChatWindow';
import './App.css';

function App() {
  const [activeDocument, setActiveDocument] = useState(null);
  const [isListeningActive, setIsListeningActive] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState(null);
  const [voiceLanguage, setVoiceLanguage] = useState('hi-IN');
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);
  const recognitionStateRef = useRef('stopped');
  const shouldListenRef = useRef(false);
  const pausedForReplyRef = useRef(false);
  const restartTimerRef = useRef(null);
  const transcriptIdRef = useRef(0);
  const voiceLanguageRef = useRef('hi-IN');

  function startRecognition() {
    const recognition = recognitionRef.current;
    if (!recognition || recognitionStateRef.current !== 'stopped') return;

    recognition.lang = voiceLanguageRef.current;
    recognitionStateRef.current = 'starting';
    try {
      recognition.start();
    } catch (error) {
      recognitionStateRef.current = 'stopped';
      if (error.name === 'InvalidStateError') {
        recognitionStateRef.current = 'running';
        return;
      }

      shouldListenRef.current = false;
      setIsListeningActive(false);
      setVoiceError('Voice recognition could not start. Check your microphone and browser permissions.');
      console.error('Speech recognition could not start:', error);
    }
  }

  function stopRecognition() {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    const recognition = recognitionRef.current;
    if (!recognition || recognitionStateRef.current === 'stopped') return;

    try {
      recognition.stop();
    } catch (error) {
      if (error.name !== 'InvalidStateError') {
        console.error('Speech recognition could not stop:', error);
      }
    }
  }

  function pauseListening() {
    pausedForReplyRef.current = true;
    setIsListeningActive(false);
    stopRecognition();
  }

  function resumeListening() {
    if (!shouldListenRef.current) return;
    pausedForReplyRef.current = false;
    if (recognitionStateRef.current === 'stopped') {
      startRecognition();
    }
  }

  function toggleMic() {
    if (shouldListenRef.current) {
      shouldListenRef.current = false;
      pausedForReplyRef.current = false;
      stopRecognition();
      setIsListeningActive(false);
      setVoiceError('');
    } else {
      if (!recognitionRef.current) {
        setVoiceError('Speech recognition is unavailable. Please use Chrome or Edge.');
        return;
      }
      shouldListenRef.current = true;
      pausedForReplyRef.current = false;
      setVoiceError('');
      setIsListeningActive(true);
      startRecognition();
    }
  }

  function toggleVoiceLanguage() {
    const nextLanguage = voiceLanguageRef.current === 'hi-IN' ? 'en-IN' : 'hi-IN';
    voiceLanguageRef.current = nextLanguage;
    setVoiceLanguage(nextLanguage);
    setVoiceError('');
    if (shouldListenRef.current) stopRecognition();
  }

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError('Speech recognition is unavailable. Please use Chrome or Edge.');
      return undefined;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = voiceLanguageRef.current;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      recognitionStateRef.current = 'running';
      setIsListeningActive(true);
    };

    recognition.onresult = (event) => {
      const finalParts = [];
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalParts.push(result[0].transcript.trim());
      }

      const transcript = finalParts.join(' ').trim();
      if (transcript && shouldListenRef.current && !pausedForReplyRef.current) {
        setVoiceError('');
        pauseListening();
        setVoiceTranscript({ id: ++transcriptIdRef.current, text: transcript });
      }
    };

    recognition.onnomatch = () => {
      setVoiceError('I could not recognize that. Try the HI/EN speech-language switch and speak clearly.');
    };

    recognition.onerror = (event) => {
      console.warn('Speech recognition error:', event.error);
      const errorMessages = {
        'no-speech': 'No speech detected. Speak clearly near the microphone and try again.',
        'audio-capture': 'No microphone was detected. Check your microphone connection.',
        'not-allowed': 'Microphone access is blocked. Allow microphone access for this site.',
        'service-not-allowed': 'Speech recognition is blocked by the browser.',
        'language-not-supported': 'This speech language is not supported by the browser.',
        network: 'Speech recognition needs an internet connection. Check your connection and retry.'
      };
      setVoiceError(errorMessages[event.error] || `Speech recognition failed: ${event.error}.`);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        shouldListenRef.current = false;
        pausedForReplyRef.current = false;
        setIsListeningActive(false);
      } else if (event.error === 'language-not-supported') {
        shouldListenRef.current = false;
        setIsListeningActive(false);
      }
    };

    recognition.onend = () => {
      recognitionStateRef.current = 'stopped';
      if (shouldListenRef.current && !pausedForReplyRef.current && !restartTimerRef.current) {
        restartTimerRef.current = setTimeout(() => {
          restartTimerRef.current = null;
          startRecognition();
        }, 350);
      }
    };

    return () => {
      shouldListenRef.current = false;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      if (recognitionStateRef.current !== 'stopped') {
        try {
          recognition.stop();
        } catch (error) {
          if (error.name !== 'InvalidStateError') {
            console.error('Speech recognition cleanup failed:', error);
          }
        }
      }
      recognitionRef.current = null;
      recognitionStateRef.current = 'stopped';
    };
  }, []);

  useEffect(() => {
    const resumeWhenVisible = () => {
      if (document.visibilityState !== 'visible' || !shouldListenRef.current) return;
      if (window.speechSynthesis?.speaking || window.speechSynthesis?.pending) return;

      pausedForReplyRef.current = false;
      resumeListening();
    };

    document.addEventListener('visibilitychange', resumeWhenVisible);
    return () => document.removeEventListener('visibilitychange', resumeWhenVisible);
  }, []);

  return (
    <div className="app-container">
      {/* Background Cyber Grid & Ambient Glows */}
      <div className="hud-grid-bg" />
      <div className="hud-glow glow-left" />
      <div className="hud-glow glow-right" />

      <header className="hud-header">
        <div className="hud-brand">
          <button
            type="button"
            className={`reactor-shell ${isListeningActive ? 'active' : 'paused'}`}
            onClick={toggleMic}
            title="Click to toggle Voice Engine"
            aria-label={isListeningActive ? 'Pause voice engine' : 'Enable voice engine'}
          >
            <span className="reactor-ring outer-ring" />
            <span className="reactor-ring inner-ring" />
            <span className="reactor-core" />
          </button>

          <div className="brand-text">
            <h1>J.A.R.V.I.S</h1>
            <p className="hud-subtitle">
              AI Desktop Assistant &bull; LangChain, RAG &amp; OS Automation
            </p>
          </div>
        </div>

        <div className="header-status-row">
          <span className={`voice-pill ${isListeningActive ? 'online' : 'paused'}`}>
            <span className="pulse-dot" />
            {isListeningActive ? 'Listening' : 'Voice Engine Paused'}
          </span>
          <span className="status-pill">
            <span className="dot-cyan" /> SYSTEM ONLINE
          </span>
          <span className="status-pill">
            <span className="dot-cyan" /> AI CORE ACTIVE
          </span>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="dashboard-layout">
        <aside className="hud-panel sidebar-panel">
          <div className="panel-header">
            <span className="panel-tag">MODULE 01</span>
            <h2>Knowledge Base (RAG)</h2>
          </div>

          <div className="panel-body">
            <PdfUpload onUploadSuccess={(file) => setActiveDocument(file)} />

            <div className={`doc-status-card ${activeDocument ? 'loaded' : ''}`}>
              <span className="doc-label">ACTIVE DOCUMENT</span>
              <p className="doc-name">
                {activeDocument
                  ? typeof activeDocument === 'string'
                    ? activeDocument
                    : activeDocument.name || 'Document Loaded'
                  : 'No PDF loaded yet'}
              </p>
            </div>
          </div>
        </aside>

        <section className="hud-panel chat-panel">
          <div className="panel-header">
            <span className="panel-tag">MODULE 02</span>
            <h2>Neural Command Interface</h2>
          </div>

          <div className="panel-body chat-body">
            <ChatWindow
              isListening={isListeningActive}
              voiceLanguage={voiceLanguage}
              voiceError={voiceError}
              onToggleListening={toggleMic}
              onToggleVoiceLanguage={toggleVoiceLanguage}
              pauseListening={pauseListening}
              resumeListening={resumeListening}
              voiceTranscript={voiceTranscript}
            />
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;