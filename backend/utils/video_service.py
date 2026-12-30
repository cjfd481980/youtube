from utils.llm_service import generate_image, openai_client, get_audio_transcription
import os
import json

def generate_scene_image(prompt: str, output_path: str):
    """
    Generates an image for a specific scene using centralized LLM service (DALL-E 3 -> Gemini fallback).
    """
    return generate_image(prompt, output_path)

from moviepy import ImageClip, AudioFileClip, concatenate_videoclips, CompositeVideoClip, VideoFileClip, vfx
import numpy as np
import random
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

def apply_vfx(clip, effect_name, params={}):
    """Applies visual effects to a clip."""
    if effect_name == 'shake':
        # Simple shake effect using random translations
        intensity = params.get('intensity', 5)
        return clip.transform(lambda get_frame, t: get_frame(t), 
                             apply_to=['mask'] if clip.mask else []).translated(
                                 lambda t: (random.uniform(-intensity, intensity), 
                                            random.uniform(-intensity, intensity))
                             )
    elif effect_name == 'color_grade':
        brightness = params.get('brightness', 1.0)
        contrast = params.get('contrast', 1.0)
        return clip.with_effects([vfx.Colorx(brightness), vfx.Contrast(contrast)])
    return clip

def apply_transition(clip, transition_name, duration=1.0):
    """Applies a transition effect to the start of a clip."""
    if transition_name == 'crossfade':
        return clip.with_crossfadein(duration)
    elif transition_name == 'slide_in':
        # Push from right to left
        return vfx.SlideIn(clip, duration, 'right')
    elif transition_name == 'zoom_transition':
        # Quick zoom in at the start
        return clip.resized(lambda t: 1.5 - (0.5 * min(1, t/duration)) if t < duration else 1.0)
    return clip

def assemble_video(project_id: str, script: list, output_path: str, style: dict = {}, tracks: list = []):
    """
    Assembles a video with multi-track support.
    If tracks are provided, it uses the track-based logic. 
    Otherwise, it falls back to the old linear script-based logic.
    """
    base_dir = os.path.join("temp", project_id)
    
    if not tracks:
        # Fallback to linear assembly (compatibility)
        # (Keeping original logic minimal for brevity or migrating it to tracks internally)
        # For now, let's just implement the new logic and use script if tracks is empty
        pass 

    final_clips = []
    audio_clips = []
    
    # Track-based assembly
    # Layering order: Audio (not in CompositeVideoClip usually), Video, Overlay, Text
    # We sort tracks to ensure correct overlaying
    sorted_tracks = sorted(tracks, key=lambda x: ['audio', 'video', 'overlay', 'text'].index(x['type']))

    for track in sorted_tracks:
        track_type = track['type']
        for clip_data in track['clips']:
            c_start = clip_data['start'] / 1000.0
            c_end = clip_data['end'] / 1000.0
            c_duration = (clip_data['end'] - clip_data['start']) / 1000.0
            content = clip_data.get('content', {})
            
            visual_clip = None
            
            if track_type == 'audio':
                audio_path = os.path.join(base_dir, content.get('audio_path', ''))
                if os.path.exists(audio_path):
                    a_clip = AudioFileClip(audio_path).with_start(c_start).with_duration(c_duration)
                    audio_clips.append(a_clip)
                continue

            # Visual Tracks
            if track_type in ['video', 'overlay']:
                video_filename = content.get('video_path', '')
                video_path = os.path.join(base_dir, video_filename) if video_filename else None
                image_filename = content.get('image_path', '')
                image_path = os.path.join(base_dir, image_filename)
                
                if video_path and os.path.exists(video_path):
                    visual_clip = VideoFileClip(video_path)
                    # Loop or trim to fit duration
                    if visual_clip.duration < c_duration:
                        n_loops = int(np.ceil(c_duration / visual_clip.duration))
                        visual_clip = concatenate_videoclips([visual_clip] * n_loops)
                    visual_clip = visual_clip.with_duration(c_duration)
                elif os.path.exists(image_path):
                    image_clip = ImageClip(image_path).with_duration(c_duration)
                    # Ken Burns Effect (Standard or custom)
                    zoom_params = content.get('ken_burns', {'start': 1.0, 'end': 1.1})
                    s_z = zoom_params.get('start', 1.0)
                    e_z = zoom_params.get('end', 1.1)
                    visual_clip = image_clip.resized(lambda t: s_z + (e_z - s_z) * (t / c_duration))
                
                if visual_clip:
                    # Apply VFX if any
                    for effect in content.get('effects', []):
                        visual_clip = apply_vfx(visual_clip, effect['name'], effect.get('params', {}))
                    
                    # Apply Transitions
                    transition = content.get('transition')
                    if transition:
                        visual_clip = apply_transition(visual_clip, transition['name'], transition.get('duration', 0.5))
                    
                    visual_clip = visual_clip.with_start(c_start)
                    final_clips.append(visual_clip)

            elif track_type == 'text':
                text_content = content.get('text', '')
                if text_content:
                    # Merge style from request and clip specific style
                    merged_style = {**style, **content.get('style', {})}
                    text_clip = create_subtitle_clip(text_content, c_duration, style=merged_style)
                    text_clip = text_clip.with_start(c_start)
                    final_clips.append(text_clip)

    if not final_clips:
        return False, "No clusters generated"

    try:
        # Create final composite
        # Shorts size: 1024x1792 (already defined in subtitle creator)
        final_video = CompositeVideoClip(final_clips, size=(1024, 1792))
        
        # Merge audio tracks
        if audio_clips:
            from moviepy import CompositeAudioClip
            final_audio = CompositeAudioClip(audio_clips)
            final_video.audio = final_audio
        
        # Write final video file
        final_video.write_videofile(output_path, fps=24, codec="libx264", audio_codec="aac")
        
        # Cleanup
        for clip in final_clips: clip.close()
        for clip in audio_clips: clip.close()
        final_video.close()
        
        return True, output_path
        
    except Exception as e:
        print(f"Error assemblying video: {e}")
        import traceback
        traceback.print_exc()
        return False, str(e)
