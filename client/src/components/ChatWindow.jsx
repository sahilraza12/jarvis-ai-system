import React, { useState, useRef, useEffect } from 'react';
import { askQuestion, clearSession, getInstantBrowserCommand } from '../services/api';
import { speakJarvis, stopSpeech } from '../services/voice';
import Typewriter from './Typewriter';

const ChatWindow = ({ isListening, onToggleListening, pauseListening, resumeListening, voiceTranscript }) => {
  const [question, setQuestion] = useState('');
  const [chatLog, setChatLog] = useState([
    {
      sender: 'ai',
      text: 'Boss, You can use me by simply typing a question or command—anything from "What\'s the weather?" to "Set a reminder for 3 pm." Just state what you need, and I\'ll provide the information or perform the task. If you want to explore specific features, let me know what you\'d like to try.'
    }
  ]);
  const [loading, setLoading] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceGender, setVoiceGender] = useState('male');
  const [voiceAccent, setVoiceAccent] = useState('foreign');
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatLog, loading]);

  const handleSend = async (customQuestion, fromVoice = false) => {
    // 🛑 Naya Question Send Hote Hi Purani Voice Instant Stop
    stopSpeech();

    const queryToSend = customQuestion || question;
    if (!queryToSend.trim()) return;

    const userMessage = { sender: 'user', text: queryToSend };
    setChatLog((prev) => [...prev, userMessage]);
    setQuestion('');
    setLoading(true);
    let resumeAfterSpeech = false;

    try {
      const instantResult = getInstantBrowserCommand(queryToSend);
      if (instantResult) {
        setChatLog((prev) => [...prev, {
          sender: 'ai',
          text: instantResult.answer,
          sources: []
        }]);
        setLoading(false);
        if (voiceEnabled) {
          resumeAfterSpeech = speakJarvis(instantResult.answer, voiceGender, voiceAccent, {
            onStart: pauseListening,
            onEnd: resumeListening
          });
        }
        if (fromVoice && !resumeAfterSpeech) resumeListening();
        return;
      }

      const res = await askQuestion(queryToSend);
      if (!res.success) {
        throw new Error(res.error || 'The assistant could not generate a response.');
      }

      const aiMessage = {
        sender: 'ai',
        text: res.answer,
        sources: res.sources
      };
      setChatLog((prev) => [...prev, aiMessage]);

      if (voiceEnabled) {
        resumeAfterSpeech = speakJarvis(res.answer, voiceGender, voiceAccent, {
          onStart: pauseListening,
          onEnd: resumeListening
        });
      }
    } catch (err) {
      console.error(err);
      const errorText = err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT'
        ? 'The assistant response timed out. Please try again or check the server/API configuration.'
        : err.response?.data?.error || err.message;
      const errorMessage = {
        sender: 'ai',
        text: `Error: ${errorText}`
      };
      setChatLog((prev) => [...prev, errorMessage]);
    } finally {
      setLoading(false);
      if (fromVoice && !resumeAfterSpeech) resumeListening();
    }
  };

  const handleSendRef = useRef(handleSend);
  handleSendRef.current = handleSend;

  useEffect(() => {
    if (!voiceTranscript?.text) return;
    setQuestion(voiceTranscript.text);
    handleSendRef.current(voiceTranscript.text, true);
  }, [voiceTranscript]);

  const handleClearSession = async () => {
    if (!window.confirm("Reset JARVIS Memory & Vector Database?")) return;
    stopSpeech();
    try {
      await clearSession();
      setChatLog([]);
    } catch (err) {
      alert("Failed to clear session: " + err.message);
    }
  };

  return (
    <div className="hud-card">
      <div className="chat-toolbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', flexWrap: 'wrap', gap: '10px' }}>
        <div className="hud-title" style={{ margin: 0 }}>
          <span>⚡ JARVIS INTELLIGENCE INTERFACE</span>
        </div>
        
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn-hud"
            style={{ padding: '4px 10px', fontSize: '0.75rem' }}
            onClick={() => setVoiceAccent(voiceAccent === 'foreign' ? 'indian' : 'foreign')}
            title="Toggle Accent"
          >
            ACCENT: {voiceAccent === 'foreign' ? '🌐 FOREIGN (UK/US)' : '🇮🇳 INDIAN'}
          </button>

          <button
            className="btn-hud"
            style={{ padding: '4px 10px', fontSize: '0.75rem' }}
            onClick={() => setVoiceGender(voiceGender === 'male' ? 'female' : 'male')}
            title="Toggle Voice Gender"
          >
            VOICE: {voiceGender === 'male' ? '👨 MALE' : '👩 FEMALE'}
          </button>

          <button 
            className={`voice-toggle-btn ${voiceEnabled ? 'active' : ''}`}
            onClick={() => {
              if (voiceEnabled) stopSpeech();
              setVoiceEnabled(!voiceEnabled);
            }}
            title={voiceEnabled ? "Mute Voice Output" : "Enable Voice Output"}
          >
            {voiceEnabled ? '🔊' : '🔇'}
          </button>

          <button className="btn-hud-danger" onClick={handleClearSession}>
            CLEAR MEMORY
          </button>
        </div>
      </div>

      <div className="chat-window-container">
        {chatLog.length === 0 && (
          <p style={{ color: 'var(--cyan-glow)', textAlign: 'center', marginTop: '120px', fontFamily: 'Orbitron', letterSpacing: '2px', opacity: 0.6 }}>
            SYSTEM READY. UPLOAD DOCUMENT OR INITIATE VOICE COMMAND...
          </p>
        )}
        {chatLog.map((msg, idx) => {
          const isLatestAiMessage = msg.sender === 'ai' && idx === chatLog.length - 1;

          return (
            <div key={idx} className={`msg-wrapper ${msg.sender}`}>
              <span className="msg-sender">
                {msg.sender === 'user' ? 'USER // AUTHORIZED' : 'JARVIS // SYSTEM RESPONSE'}
              </span>
              <div className={msg.sender === 'user' ? 'msg-bubble-user' : 'msg-bubble-ai'}>
                {msg.sender === 'ai' && isLatestAiMessage ? (
                  <Typewriter text={msg.text} speed={1} />
                ) : (
                  msg.text
                )}

                {msg.sources && msg.sources.length > 0 && (
                  <details className="sources-accordion" style={{ marginTop: '12px' }}>
                    <summary className="sources-summary" style={{ color: 'var(--cyan-glow)', cursor: 'pointer', fontSize: '0.8rem' }}>
                      🔍 RELEVANT DATA CHUNKS ({msg.sources.length})
                    </summary>
                    <div className="sources-list" style={{ marginTop: '8px' }}>
                      {msg.sources.map((src) => (
                        <div key={src.id} className="source-item" style={{ background: 'rgba(0,243,255,0.05)', padding: '8px', border: '1px solid rgba(0,243,255,0.2)', marginBottom: '5px' }}>
                          <div style={{ color: '#00f3ff', fontWeight: 'bold' }}>CHUNK #{src.id} · PAGE {src.page ?? 'N/A'}</div>
                          <div>{src.content}</div>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </div>
          );
        })}
        {loading && (
          <div className="msg-wrapper ai">
            <span className="msg-sender">JARVIS // PROCESSING DATA</span>
            <div className="typing-indicator">
              <div className="typing-dot"></div>
              <div className="typing-dot"></div>
              <div className="typing-dot"></div>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <div className="hud-input-group">
        <button 
          className={`voice-toggle-btn ${isListening ? 'active' : ''}`}
          onClick={onToggleListening}
          title={isListening ? 'Pause background listening' : 'Enable background listening'}
          style={{ width: '45px', height: '45px', borderRadius: '8px' }}
        >
          {isListening ? '🎙️' : '🎤'}
        </button>
        <input
          type="text"
          className="hud-input"
          placeholder={isListening ? "Listening... Speak now!" : "ENTER COMMAND OR ASK QUESTION..."}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              stopSpeech(); // Enter press hone par bhi speech stop ho jayegi
              handleSend();
            }
          }}
        />
        <button className="btn-hud" onClick={() => handleSend()} disabled={loading}>
          EXECUTE
        </button>
      </div>
    </div>
  );
};

export default ChatWindow;