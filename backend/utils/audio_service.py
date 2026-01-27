import os
import requests
from dotenv import load_dotenv

load_dotenv()

ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY")
# Default Voice: "Adam" or "Josh"
DEFAULT_VOICE_ID = "pNInz6obpg8ndclQU7Rc" 

def generate_voiceover(text: str, output_path: str):
    """
    Generates voiceover using ElevenLabs API.
    """
    if not ELEVENLABS_API_KEY:
        print("ElevenLabs API Key missing. Skipping audio generation.")
        return False

    try:
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{DEFAULT_VOICE_ID}"
        
        headers = {
            "Accept": "audio/mpeg",
            "Content-Type": "application/json",
            "xi-api-key": ELEVENLABS_API_KEY
        }
        
        data = {
            "text": text,
            "model_id": "eleven_multilingual_v2",
            "voice_settings": {
                "stability": 0.5,
                "similarity_boost": 0.75
            }
        }
        
        response = requests.post(url, json=data, headers=headers)
        
        if response.status_code == 200:
            with open(output_path, "wb") as f:
                f.write(response.content)
            return True
        elif response.status_code == 404:
            print(f"Voice {DEFAULT_VOICE_ID} not found. Attempting fallback to first available voice.")
            voices_res = requests.get("https://api.elevenlabs.io/v1/voices", headers={"xi-api-key": ELEVENLABS_API_KEY})
            if voices_res.status_code == 200:
                available_voices = voices_res.json().get("voices", [])
                if available_voices:
                    fallback_id = available_voices[0]["voice_id"]
                    print(f"Using fallback voice: {available_voices[0]['name']} ({fallback_id})")
                    url = f"https://api.elevenlabs.io/v1/text-to-speech/{fallback_id}"
                    response = requests.post(url, json=data, headers=headers)
                    if response.status_code == 200:
                        with open(output_path, "wb") as f:
                            f.write(response.content)
                        return True
            
        print(f"Error ElevenLabs: {response.status_code} - {response.text}")
        return False
    except Exception as e:
        print(f"Exception in ElevenLabs: {str(e)}")
        return False
