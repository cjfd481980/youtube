from utils.llm_service import generate_video
import os
import subprocess
import json

def get_video_duration(video_path: str) -> float:
    """
    Extracts the duration of a video file in seconds using ffprobe.
    Returns 0.0 if extraction fails.
    """
    try:
        cmd = [
            'ffprobe', '-v', 'error',
            '-show_entries', 'format=duration',
            '-of', 'json',
            video_path
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        data = json.loads(result.stdout)
        duration = float(data['format']['duration'])
        print(f"✅ Extracted video duration: {duration}s from {video_path}")
        return duration
    except Exception as e:
        print(f"❌ Error extracting video duration from {video_path}: {e}")
        return 0.0

def get_audio_duration(audio_path: str) -> float:
    """
    Extracts the duration of an audio file in seconds using ffprobe.
    Returns 0.0 if extraction fails.
    """
    try:
        cmd = [
            'ffprobe', '-v', 'error',
            '-show_entries', 'format=duration',
            '-of', 'json',
            audio_path
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        data = json.loads(result.stdout)
        duration = float(data['format']['duration'])
        print(f"✅ Extracted audio duration: {duration}s from {audio_path}")
        return duration
    except Exception as e:
        print(f"❌ Error extracting audio duration from {audio_path}: {e}")
        return 0.0

def animate_scene(image_path: str, prompt: str, output_path: str) -> bool:
    """
    Main function to animate a scene with fallback logic.
    Tries Google Veo first, then OpenAI Sora.
    """
    # Attempt 1: Google Veo
    print(f"Attempting video generation with Google Veo for {image_path}...")
    if generate_video(image_path, prompt, output_path, provider="google"):
        return True
    
    # Fallback: OpenAI Sora
    print(f"Fallback: Attempting video generation with OpenAI Sora for {image_path}...")
    if generate_video(image_path, prompt, output_path, provider="openai"):
        return True
    
    print("CRITICAL: All video generation providers failed.")
    return False
