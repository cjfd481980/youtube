from utils.llm_service import generate_image, openai_client, get_audio_transcription
import os
import json

def generate_scene_image(prompt: str, output_path: str):
    """
    Generates an image for a specific scene using centralized LLM service (DALL-E 3 -> Gemini fallback).
    """
    return generate_image(prompt, output_path)

from moviepy import ImageClip, AudioFileClip, concatenate_videoclips, CompositeVideoClip
import numpy as np
from PIL import Image, ImageDraw, ImageFont

def hex_to_rgb(h, alpha=255):
    h = h.lstrip('#')
    if len(h) == 6:
        return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) + (alpha,)
    return (255, 255, 255, alpha)

def create_subtitle_clip(text: str, duration: float, size: tuple = (1024, 1792), style: dict = {}):
    """
    Creates a transparent subtitle clip using Pillow with custom styling.
    Supports font size, color, background, shadows, and positioning.
    """
    img = Image.new('RGBA', size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    font_size = style.get('fontSize', 70)
    text_color = hex_to_rgb(style.get('color', '#ffff00'))
    bg_color_hex = style.get('backgroundColor', '#000000')
    bg_opacity = int(style.get('backgroundOpacity', 0.5) * 255)
    bg_color = hex_to_rgb(bg_color_hex, bg_opacity)
    has_shadow = style.get('hasShadow', True)
    font_family = style.get('fontFamily', 'arial.ttf').lower()
    position = style.get('position', 'bottom')

    # Y-coordinate mapping
    y_map = {
        'top': size[1] * 0.15,
        'center': size[1] * 0.5,
        'bottom': size[1] * 0.75
    }
    text_y = y_map.get(position, size[1] * 0.75)

    # Try to load the requested font or fallback
    font_paths = [
        font_family,
        os.path.join("C:\\Windows\\Fonts", font_family),
        os.path.join("C:\\Windows\\Fonts", "arial.ttf"),
        "arial.ttf"
    ]
    
    font = None
    for p in font_paths:
        try:
            if not p.endswith('.ttf'): p += '.ttf'
            font = ImageFont.truetype(p, font_size)
            break
        except:
            continue
    
    if not font:
        font = ImageFont.load_default()

    # Text wrapping logic
    words = text.split()
    lines = []
    curr = []
    for w in words:
        test_line = " ".join(curr + [w])
        # Simple character-based width check for wrapping
        if len(test_line) > 20: 
            lines.append(" ".join(curr))
            curr = [w]
        else:
            curr.append(w)
    lines.append(" ".join(curr))
    wrapped_text = "\n".join(lines)

    # Calculate text bounding box for background
    bbox = draw.textbbox((size[0]//2, text_y), wrapped_text, font=font, anchor="mm", align="center")
    
    # Draw background box if opacity > 0
    if bg_opacity > 0:
        padding = 20
        bg_bbox = [bbox[0]-padding, bbox[1]-padding, bbox[2]+padding, bbox[3]+padding]
        draw.rounded_rectangle(bg_bbox, radius=15, fill=bg_color)

    # Draw shadows if enabled
    if has_shadow:
        draw.text((size[0]//2, text_y), wrapped_text, font=font, fill=(0,0,0,255), 
                  anchor="mm", align="center", stroke_width=4, stroke_fill=(0,0,0,255))

    # Main text
    draw.text((size[0]//2, text_y), wrapped_text, font=font, fill=text_color, 
              anchor="mm", align="center")

    return ImageClip(np.array(img)).with_duration(duration)

def assemble_video(project_id: str, script: list, output_path: str, style: dict = {}):
    """
    Assembles a video with custom subtitle styling.
    """
    clips = []
    base_dir = os.path.join("temp", project_id)
    
    try:
        for i, scene in enumerate(script):
            image_path = os.path.join(base_dir, scene.get('image_path', ''))
            audio_path = os.path.join(base_dir, scene.get('audio_path', ''))
            
            if not os.path.exists(image_path) or not os.path.exists(audio_path):
                continue
                
            audio_clip = AudioFileClip(audio_path)
            image_clip = ImageClip(image_path).with_duration(audio_clip.duration)
            
            # Subtitle Logic
            sync_words = style.get('syncWords', False)
            
            if sync_words:
                # Word-by-word synchronization using centralized service
                words_data = get_audio_transcription(audio_path)
                if words_data:
                    # Create a composite of mini-subtitle clips
                    word_clips = []
                    for word in words_data:
                        w_text = word['word']
                        w_start = word['start']
                        w_end = word['end']
                        w_duration = w_end - w_start
                        if w_duration <= 0: continue
                        
                        w_clip = create_subtitle_clip(w_text, w_duration, style=style).with_start(w_start)
                        word_clips.append(w_clip)
                    
                    subtitle_layer = CompositeVideoClip(word_clips, size=(1024, 1792))
                else:
                    # Fallback if Whisper fails
                    subtitle_layer = create_subtitle_clip(scene.get('text', ''), audio_clip.duration, style=style)
            else:
                # Normal static subtitle
                subtitle_layer = create_subtitle_clip(scene.get('text', ''), audio_clip.duration, style=style)
            
            composite = CompositeVideoClip([image_clip, subtitle_layer])
            composite.audio = audio_clip
            clips.append(composite)
        
        if not clips:
            return False, "No clusters generated"
            
        # Concatenate all clips
        final_video = concatenate_videoclips(clips, method="compose")
        
        # Write final video file
        final_video.write_videofile(output_path, fps=24, codec="libx264", audio_codec="aac")
        
        # Cleanup
        for clip in clips:
            clip.close()
        final_video.close()
        
        return True, output_path
        
    except Exception as e:
        print(f"Error assemblying video: {e}")
        return False, str(e)
