import { useState, useRef, useEffect } from "react";
import { createClient, LiveClient, LiveTranscriptionEvents } from "@deepgram/sdk";
import { Mic, Settings, Copy, X, Globe } from "lucide-react";
import "./App.css";

function App() {
  const [apiKey, setApiKey] = useState(localStorage.getItem("deepgram_key") || "");
  const [showSettings, setShowSettings] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [partialTranscript, setPartialTranscript] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const socketRef = useRef<LiveClient | null>(null);
  const deepgramRef = useRef<any>(null);

  // Initialize Deepgram on API key change
  useEffect(() => {
    if (apiKey) {
      localStorage.setItem("deepgram_key", apiKey);
    }
  }, [apiKey]);
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Stop media recorder
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
        mediaRecorderRef.current = null;
      }
      // Close socket
      if (socketRef.current) {
        socketRef.current.requestClose();
        socketRef.current = null;
      }
    };
  }, []);

  const startRecording = async () => {
    if (isRecording || socketRef.current) return;

    if (!apiKey) {
      setShowSettings(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const deepgram = createClient(apiKey);
      deepgramRef.current = deepgram;

      const connection = deepgram.listen.live({
        model: "nova-2",
        language: "en-US",
        smart_format: true,
        interim_results: true,
      });

      socketRef.current = connection;

      connection.on(LiveTranscriptionEvents.Open, () => {
        console.log("Deepgram connected");

        // Start MediaRecorder
        const mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
        mediaRecorderRef.current = mediaRecorder;

        mediaRecorder.addEventListener("dataavailable", (event) => {
          if (event.data.size > 0 && connection.getReadyState() === 1) {
            connection.send(event.data);
          }
        });

        mediaRecorder.start(100); // 100ms chunks
        setIsRecording(true);
      });

      connection.on(LiveTranscriptionEvents.Transcript, (data) => {
        const received = data.channel.alternatives[0].transcript;
        if (received && data.is_final) {
          console.log("Final:", received);
          setTranscript((prev) => (prev ? prev + " " : "") + received);
          setPartialTranscript("");
        } else if (received) {
          console.log("Partial:", received);
          setPartialTranscript(received);
        }
      });

      connection.on(LiveTranscriptionEvents.Close, () => {
        console.log("Deepgram disconnected");
        setIsRecording(false);
      });

      connection.on(LiveTranscriptionEvents.Error, (err) => {
        console.error("Deepgram error", err);
        setIsRecording(false);
      });

    } catch (error) {
      console.error("Error accessing microphone or connecting", error);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop()); // Stop mic
      mediaRecorderRef.current = null;
    }

    if (socketRef.current) {
      // Send close message? Usually just closing the socket.
      // Connection might wait for final transcript.
      // But SDK logic usually handles finish.
      // For now we just let it exist or finish.
      // deepgram sdk v3 "finish" method?
      socketRef.current.requestClose();
      socketRef.current = null;
    }
    setIsRecording(false);
  };

  const handleCopy = () => {
    const fullText = (transcript + " " + partialTranscript).trim();
    navigator.clipboard.writeText(fullText);
  };

  return (
    <div className="app-container">
      <header className="header">
        <div className="title flex items-center gap-2">
          <Globe size={20} />
          <span>Voice Flow</span>
        </div>
        <button
          className="settings-btn"
          onClick={() => setShowSettings(true)}
          title="Settings"
        >
          <Settings size={20} />
        </button>
      </header>

      <div className="transcript-area">
        {transcript || partialTranscript ? (
          <>
            <span>{transcript}</span>
            <span style={{ opacity: 0.6 }}>{partialTranscript ? " " + partialTranscript : ""}</span>
          </>
        ) : (
          <div className="placeholder">
            Press the button and start speaking...
          </div>
        )}

        {(transcript || partialTranscript) && (
          <button
            onClick={handleCopy}
            style={{
              position: 'absolute',
              top: '10px',
              right: '10px',
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              borderRadius: '4px',
              padding: '4px',
              cursor: 'pointer',
              color: 'var(--text-secondary)'
            }}
          >
            <Copy size={16} />
          </button>
        )}
      </div>

      <div className="controls">
        <button
          className={`mic-button ${isRecording ? 'recording' : ''}`}
          onMouseDown={startRecording}
          onMouseUp={stopRecording}
          onMouseLeave={stopRecording} // Safety: stop if mouse leaves button
          title="Hold to Record"
        >
          <Mic size={32} />
        </button>
      </div>

      {showSettings && (
        <div className="settings-modal" onClick={() => setShowSettings(false)}>
          <div className="settings-content" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ margin: 0 }}>Settings</h3>
              <button
                onClick={() => setShowSettings(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div className="input-group">
              <label className="input-label">Deepgram API Key</label>
              <input
                type="password"
                className="api-input"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Enter your Deepgram API Key"
              />
            </div>

            <button className="save-btn" onClick={() => setShowSettings(false)}>
              Save & Close
            </button>

            <p style={{ marginTop: '12px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Get your key from <a href="https://console.deepgram.com" target="_blank" style={{ color: 'var(--primary-color)' }}>console.deepgram.com</a>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
