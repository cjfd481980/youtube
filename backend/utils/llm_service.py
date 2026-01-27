import os
import json
import requests
from google import genai
from google.genai import types
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

# Initialize OpenAI client
openai_client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# Initialize Gemini client
gemini_client = genai.Client(api_key=os.getenv("GOOGLE_API_KEY"))

def ask_llm(system_prompt: str, user_prompt: str, use_json: bool = True):
    """
    Tries to get a completion from OpenAI (GPT-4o-mini).
    Falls back to Gemini 1.5 Flash if OpenAI fails.
    """
    # 1. Try OpenAI
    try:
        response = openai_client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            response_format={"type": "json_object"} if use_json else None
        )
        content = response.choices[0].message.content
        return json.loads(content) if use_json else content
    except Exception as e:
        print(f"OpenAI Error: {e}. Falling back to Gemini...")
        
    # 2. Try Gemini Fallback
    try:
        response = gemini_client.models.generate_content(
            model='gemini-2.0-flash',
            contents=user_prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                response_mime_type="application/json" if use_json else "text/plain"
            )
        )
        
        content = response.text
        return json.loads(content) if use_json else content
    except Exception as e2:
        print(f"CRITICAL: Both LLMs failed. Gemini error: {e2}")
        return None

def generate_image(prompt: str, output_path: str):
    """
    Tries to generate an image using DALL-E 3.
    Falls back to Gemini Imagen 4 if it fails.
    """
    # 1. Try DALL-E 3
    try:
        no_text_instruction = "IMPORTANT: DO NOT include any text, labels, logos, watermarks, or technical markers (like '9:16') in the image."
        full_prompt_dalle = f"YouTube Shorts style, high quality, {no_text_instruction}: {prompt}"
        
        response = openai_client.images.generate(
            model="dall-e-3",
            prompt=full_prompt_dalle,
            size="1024x1792",
            quality="standard",
            n=1
        )
        image_url = response.data[0].url
        img_data = requests.get(image_url).content
        with open(output_path, 'wb') as f:
            f.write(img_data)
        return True
    except Exception as e:
        print(f"DALL-E Error: {e}. Falling back to Gemini Imagen...")

    # 2. Try Gemini Imagen 4
    try:
        # We use the newest Imagen 4 model
        no_text_instruction = "No text, no labels, no logos, no watermarks, no technical indicators."
        full_prompt = f"{prompt}. {no_text_instruction} Aspect ratio 9:16, high resolution, cinematic shorts style."
        
        response = gemini_client.models.generate_images(
            model='imagen-4.0-generate-001',
            prompt=full_prompt,
            config=types.GenerateImagesConfig(
                number_of_images=1,
                aspect_ratio='9:16',
            )
        )
        
        if response.generated_images:
            # The SDK usually returns a list of images with .image property (PIL.Image) or .image_bytes
            img_item = response.generated_images[0]
            if hasattr(img_item.image, 'save'):
                img_item.image.save(output_path)
            else:
                # If it's bytes
                with open(output_path, 'wb') as f:
                    f.write(img_item.image.image_bytes)
            return True
            
        print("Gemini Imagen: No image in response.")
        return False
    except Exception as e2:
        print(f"CRITICAL: Image fallback failed. Gemini error: {e2}")
        return False

def get_audio_transcription(audio_path: str):
    """
    Tries to get word-level timestamps using OpenAI Whisper.
    Falls back to Gemini 2.0 Flash with a structured prompt if it fails.
    """
    # 1. Try OpenAI Whisper
    try:
        with open(audio_path, "rb") as audio_file:
            transcript = openai_client.audio.transcriptions.create(
                model="whisper-1",
                file=audio_file,
                response_format="verbose_json",
                timestamp_granularities=["word"]
            )
            if hasattr(transcript, 'words'):
                return transcript.words
    except Exception as e:
        print(f"Whisper Error: {e}. Falling back to Gemini Transcription...")

    # 2. Try Gemini Fallback
    try:
        with open(audio_path, "rb") as f:
            audio_bytes = f.read()
        
        # Determine mime type (usually mp3)
        mime_type = "audio/mpeg"
        if audio_path.lower().endswith(".wav"): mime_type = "audio/wav"
        
        prompt = """
        transcribe this audio and return word-level timestamps.
        Return ONLY a JSON object with this structure:
        {"words": [{"word": "string", "start": float, "end": float}]}
        The 'start' and 'end' should be in seconds.
        """
        
        response = gemini_client.models.generate_content(
            model='gemini-2.0-flash',
            contents=[
                types.Part.from_bytes(data=audio_bytes, mime_type=mime_type),
                prompt
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json"
            )
        )
        
        data = json.loads(response.text)
        return data.get("words", [])
    except Exception as e2:
        print(f"CRITICAL: Audio transcription fallback failed. Gemini error: {e2}")
        return []
