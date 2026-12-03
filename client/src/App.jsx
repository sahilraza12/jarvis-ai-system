import React, { useState, useEffect, useRef } from 'react';
import PdfUpload from './components/PdfUpload';
import ChatWindow from './components/ChatWindow';
import './App.css';

function App() {
  const [activeDocument, setActiveDocument] = useState(null);
  const [voiceStatus, setVoiceStatus] = useState('Voice Engine Paused');
  const [isListeningActive, setIsListeningActive] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [voiceLanguage, setVoiceLanguage] = useState('en-IN');
  const [voiceTranscript, setVoiceTranscript] = useState(null);
  const recognitionRef = useRef(null);
  const recognitionStateRef = useRef('stopped');
  const shouldListenRef = useRef(false);
  const pausedForReplyRef = useRef(false);
  const restartTimerRef = useRef(null);
  const transcriptIdRef = useRef(0);
  const voiceLanguageRef = useRef('en-IN');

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
      setVoiceStatus('Could not start microphone');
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
    setVoiceStatus('Listening paused while JARVIS replies');
    stopRecognition();
  }

  function resumeListening() {
    if (!shouldListenRef.current) return;
    pausedForReplyRef.current = false;
    setVoiceStatus('Restarting microphone...');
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
      setVoiceStatus('Voice Engine Paused');
    } else {
      if (!recognitionRef.current) return;
      shouldListenRef.current = true;
      pausedForReplyRef.current = false;
      setIsListeningActive(true);
      setVoiceStatus('Starting microphone...');
      startRecognition();
    }
  }

  function toggleVoiceLanguage() {
    const nextLanguage = voiceLanguageRef.current === 'en-IN' ? 'hi-IN' : 'en-IN';
    voiceLanguageRef.current = nextLanguage;
    setVoiceLanguage(nextLanguage);

    const shouldRestart = shouldListenRef.current && !pausedForReplyRef.current;
    if (shouldRestart) pauseListening();
    if (recognitionRef.current) recognitionRef.current.lang = nextLanguage;
    if (shouldRestart) {
      restartTimerRef.current = setTimeout(() => {
        restartTimerRef.current = null;
        resumeListening();
      }, 250);
    }
  }

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceSupported(false);
      setVoiceStatus('Speech recognition is not supported in this browser');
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
      setVoiceStatus(voiceLanguageRef.current === 'hi-IN' ? 'Listening (Hindi)' : 'Listening (English)');
    };

    recognition.onresult = (event) => {
      const finalParts = [];
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalParts.push(result[0].transcript.trim());
      }

      const transcript = finalParts.join(' ').trim();
      if (transcript && shouldListenRef.current && !pausedForReplyRef.current) {
        pauseListening();
        setVoiceTranscript({ id: ++transcriptIdRef.current, text: transcript });
      }
    };

    recognition.onerror = (event) => {
      console.warn('Speech recognition error:', event.error);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        shouldListenRef.current = false;
        pausedForReplyRef.current = false;
        setIsListeningActive(false);
        setVoiceStatus('Microphone permission blocked');
      } else if (event.error === 'language-not-supported') {
        shouldListenRef.current = false;
        setIsListeningActive(false);
        setVoiceStatus('Selected speech language is not supported');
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

  return (
    <div className="app-container">
      {/* Background Cyber Grid & Ambient Glows */}
      <div className="hud-grid-bg" />
      <div className="hud-glow glow-left" />
      <div className="hud-glow glow-right" />

      {/* Top HUD Header */}
      <header className="hud-header">
        <div className="hud-brand">
          <div
            className={`reactor-shell ${isListeningActive ? 'active' : 'paused'}`}
            onClick={toggleMic}
            title="Click to toggle Voice Engine"
          >
            <div className="reactor-ring outer-ring" />
            <div className="reactor-ring inner-ring" />
            <div className="reactor-core" />
          </div>

          <div className="brand-text">
            <h1>J.A.R.V.I.S</h1>
            <p className="hud-subtitle">
              AI Desktop Assistant &bull; LangChain, RAG &amp; OS Automation
            </p>
          </div>
        </div>

        <div className="header-status-row">
          <button
            type="button"
            className={`voice-pill ${isListeningActive ? 'online' : 'paused'}`}
            onClick={toggleMic}
            disabled={!voiceSupported}
          >
            <span className="pulse-dot" />
            {voiceStatus}
          </button>
          <button
            type="button"
            className="btn-hud"
            onClick={toggleVoiceLanguage}
            disabled={!voiceSupported}
            title="Switch speech recognition language"
          >
            INPUT: {voiceLanguage === 'en-IN' ? 'ENGLISH' : 'हिंदी'}
          </button>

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
              onToggleListening={toggleMic}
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