import speech_recognition as sr
import requests
import win32com.client
import time

# Native Windows Speech Engine (100% Reliable Audio Output)
speaker = win32com.client.Dispatch("SAPI.SpVoice")

def speak(text):
    print(f"🤖 JARVIS: {text}")
    try:
        # Speak natively via Windows SAPI
        speaker.Speak(text)
    except Exception as e:
        print(f"Audio Output Error: {e}")

def listen_continuously():
    recognizer = sr.Recognizer()
    mic = sr.Microphone()

    print("🚀 GLOBAL SYSTEM-LEVEL JARVIS ACTIVE!")
    print("🎙️ Background Listening Started... Boliye: 'Jarvis time kya hua h'")

    with mic as source:
        recognizer.adjust_for_ambient_noise(source, duration=1)

    while True:
        try:
            with mic as source:
                print("🎧 Listening...")
                audio = recognizer.listen(source, phrase_time_limit=5)
            
            raw_text = recognizer.recognize_google(audio, language="en-IN").lower()
            print(f"🎤 Heard: {raw_text}")

            # Wake-word or direct action trigger
            if "jarvis" in raw_text or "open" in raw_text or "lock" in raw_text or "time" in raw_text or "date" in raw_text:
                clean_query = raw_text.replace("jarvis", "").strip()
                if not clean_query:
                    clean_query = "hello jarvis"

                # Send request directly to Node.js Backend
                response = requests.post(
                    "http://localhost:5000/api/chat",
                    json={"question": clean_query},
                    timeout=8
                )

                if response.status_code == 200:
                    data = response.json()
                    if data.get("success") and data.get("answer"):
                        speak(data["answer"])

        except sr.UnknownValueError:
            pass # Ignore background noise
        except sr.RequestError:
            print("⚠️ Internet Connection Error!")
            time.sleep(2)
        except Exception as e:
            print(f"Error: {e}")
            time.sleep(1)

if __name__ == "__main__":
    listen_continuously()