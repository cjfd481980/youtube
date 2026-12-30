from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
import json
from pydantic import BaseModel
from utils.ai_service import generate_full_script
from utils.audio_service import generate_voiceover
from utils.video_service import generate_scene_image, assemble_video
from services.video_service import animate_scene
from utils.supabase_client import supabase # Import supabase client
import os
import uuid

class RenderRequest(BaseModel):
    style: dict = {}
    tracks: list = [] # New multi-track structure from frontend

router = APIRouter(prefix="/automation", tags=["automation"])

class ScriptRequest(BaseModel):
    analysis_data: dict = None # Make optional to support saved projects
    topic: str
    project_id: str = None
    keywords: list = []
    script: list = None # Optional: user-edited scenes

class SaveRequest(BaseModel):
    project_id: str
    script: list
    topic: str
    keywords: list = []
    tracks: list = [] # New: persist timeline state

class SceneAssetRequest(BaseModel):
    project_id: str
    scene_index: int
    text: str = None
    visual_prompt: str = None
    asset_type: str # 'image' or 'audio'
    iteration: int = 0

class VideoGenerateRequest(BaseModel):
    project_id: str
    scene_index: int

@router.post("/generate-script")
async def generate_script(req: ScriptRequest):
    """
    Step 1: Generate AI script AND Initialize Project folder/meta.
    """
    print(req.analysis_data)
    script_data = generate_full_script(req.analysis_data, req.topic)
    if not script_data:
        raise HTTPException(status_code=500, detail="Error al generar el guion con la IA.")
    
    # Early Project Initialization
    project_id = str(uuid.uuid4())
    output_dir = os.path.join("temp", project_id)
    os.makedirs(output_dir, exist_ok=True)
    
    project_meta = {
        "id": project_id,
        "name": req.topic,
        "script": script_data.get('script', []),
        "keywords": req.keywords,
        "created_at": str(uuid.uuid1()),
        "status": "draft"
    }
    
    with open(os.path.join(output_dir, "meta.json"), "w") as f:
        json.dump(project_meta, f)
        
    return {
        "project_id": project_id,
        "script": script_data.get('script', []),
        "topic": req.topic,
        "estimated_duration": script_data.get('estimated_duration', '0:45')
    }

@router.post("/generate-full-content")
async def generate_content(req: ScriptRequest):
    """
    Step 2: Take a script (possibly edited) and generate ALL assets (audio/etc).
    """
    if not req.script:
        if not req.analysis_data:
            raise HTTPException(status_code=400, detail="Se requiere el guion o los datos de análisis para generar contenido.")
        
        # Fallback if somehow script is missing
        script_data = generate_full_script(req.analysis_data, req.topic)
        req.script = script_data.get('script', []) if script_data else []

    if not req.script:
        raise HTTPException(status_code=500, detail="No hay escenas para procesar.")
    
    # Use existing ID or create new one
    project_id = req.project_id if req.project_id else str(uuid.uuid4())
    output_dir = os.path.join("temp", project_id)
    os.makedirs(output_dir, exist_ok=True)
    
    # Generate assets for each scene
    for i, scene in enumerate(req.script):
        # Audio: Generate if missing or file not found
        current_audio = scene.get('audio_path', '')
        audio_path = os.path.join(output_dir, current_audio) if current_audio else ""
        
        if not current_audio or not os.path.exists(audio_path):
            new_audio_filename = f"scene_{i}.mp3"
            new_audio_path = os.path.join(output_dir, new_audio_filename)
            if generate_voiceover(scene['text'], new_audio_path):
                scene['audio_path'] = new_audio_filename
                # Extract and save audio duration
                from services.video_service import get_audio_duration
                audio_duration = get_audio_duration(new_audio_path)
                if audio_duration > 0:
                    scene['audio_duration'] = audio_duration
        elif current_audio and os.path.exists(audio_path):
            # Audio exists but duration might not be saved yet
            if 'audio_duration' not in scene:
                from services.video_service import get_audio_duration
                audio_duration = get_audio_duration(audio_path)
                if audio_duration > 0:
                    scene['audio_duration'] = audio_duration
        
        # Image: Generate if missing or file not found
        current_img = scene.get('image_path', '')
        img_path = os.path.join(output_dir, current_img) if current_img else ""
        
        if not current_img or not os.path.exists(img_path):
            # Use current iteration if exists, otherwise default to 0
            iteration = scene.get('image_iteration', 0)
            img_filename = f"scene_{i}_v{iteration}.png"
            img_path = os.path.join(output_dir, img_filename)
            
            # Check if this specific iteration file already exists (unlikely if image_path was empty but safe)
            if not os.path.exists(img_path):
                if generate_scene_image(scene['visual_prompt'], img_path):
                    scene['image_path'] = img_filename
                    scene['image_iteration'] = iteration
            else:
                # File exists but metadata didn't point to it
                scene['image_path'] = img_filename
                scene['image_iteration'] = iteration
    
    # Save project metadata
    project_meta = {
        "id": project_id,
        "name": req.topic,
        "script": req.script,
        "keywords": req.keywords,
        "created_at": str(uuid.uuid1()),
        "status": "ready"
    }
    with open(os.path.join(output_dir, "meta.json"), "w") as f:
        json.dump(project_meta, f)

    return {
        "project_id": project_id,
        "script": req.script,
        "message": "Proyecto generado con éxito."
    }

@router.post("/save")
async def save_project(req: SaveRequest):
    """
    Saves the current state of the script without regenerating assets.
    Now uses SaveRequest model to avoid 422 errors.
    """
    output_dir = os.path.join("temp", req.project_id)
    if not os.path.exists(output_dir):
        os.makedirs(output_dir, exist_ok=True)
        
    meta_path = os.path.join(output_dir, "meta.json")
    meta = {}
    if os.path.exists(meta_path):
        with open(meta_path, "r") as f:
            meta = json.load(f)
            
    meta.update({
        "id": req.project_id,
        "name": req.topic,
        "script": req.script,
        "keywords": req.keywords,
        "tracks": req.tracks, # Persist tracks
        "updated_at": str(uuid.uuid1())
    })
    
    with open(meta_path, "w") as f:
        json.dump(meta, f)
    
    # Sync with Supabase
    try:
        supabase.table("videos_generated").update({
            "title": req.topic,
            "metadata": meta,
            "updated_at": "now()"
        }).eq("id", req.project_id).execute()
    except Exception as e:
        print(f"Supabase sync warning: {e}")
        # Not a fatal error for local workflow, but useful to log
        
    return {"status": "success", "message": "Progreso guardado correctamente."}

@router.get("/download/{project_id}")
async def download_project_video(project_id: str):
    """
    Forces download of the final video.
    """
    path = os.path.join("temp", project_id, "final_video.mp4")
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="El video aún no ha sido renderizado.")
        
    return FileResponse(
        path, 
        filename=f"AutoViral_{project_id}.mp4",
        media_type="video/mp4"
    )

@router.post("/render")
async def render_project(project_id: str, req: RenderRequest):
    """
    Triggers the actual video rendering using MoviePy.
    """
    output_dir = os.path.join("temp", project_id)
    if not os.path.exists(output_dir):
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")
        
    meta_path = os.path.join(output_dir, "meta.json")
    if not os.path.exists(meta_path):
        raise HTTPException(status_code=404, detail="Metadata no encontrada.")
        
    with open(meta_path, "r") as f:
        meta = json.load(f)
        
    output_video_filename = "final_video.mp4"
    output_video_path = os.path.join(output_dir, output_video_filename)
    
    # Mark as processing
    meta["status"] = "processing"
    with open(meta_path, "w") as f:
        json.dump(meta, f)
        
    success, result = assemble_video(project_id, meta["script"], output_video_path, style=req.style, tracks=req.tracks)
    
    if success:
        meta["status"] = "ready"
        meta["video_url"] = f"/temp/{project_id}/{output_video_filename}"
        with open(meta_path, "w") as f:
            json.dump(meta, f)
        return {"status": "success", "video_url": meta["video_url"]}
    else:
        meta["status"] = "failed"
        meta["error"] = result
        with open(meta_path, "w") as f:
            json.dump(meta, f)
        raise HTTPException(status_code=500, detail=f"Fallo en renderizado: {result}")
@router.post("/generate-scene-asset")
async def generate_scene_asset(req: SceneAssetRequest):
    """
    Generates a specific asset (image/audio) for a single scene.
    Supports up to 5 iterations for images.
    """
    output_dir = os.path.join("temp", req.project_id)
    if not os.path.exists(output_dir):
        os.makedirs(output_dir, exist_ok=True)

    filename = ""
    success = False

    if req.asset_type == 'audio':
        filename = f"scene_{req.scene_index}.mp3"
        path = os.path.join(output_dir, filename)
        success = generate_voiceover(req.text, path)
    elif req.asset_type == 'image':
        # Filename includes iteration to allow up to 5 attempts
        filename = f"scene_{req.scene_index}_v{req.iteration}.png"
        path = os.path.join(output_dir, filename)
        success = generate_scene_image(req.visual_prompt, path)
        
    if success:
        # Update meta.json with the new asset path
        meta_path = os.path.join(output_dir, "meta.json")
        if os.path.exists(meta_path):
            with open(meta_path, "r") as f:
                meta = json.load(f)
            
            # Ensure the scene exists in the script
            if 0 <= req.scene_index < len(meta.get('script', [])):
                field = 'audio_path' if req.asset_type == 'audio' else 'image_path'
                meta['script'][req.scene_index][field] = filename
                # If image, also update iteration count if needed (frontend usually sends it)
                if req.asset_type == 'image':
                    meta['script'][req.scene_index]['image_iteration'] = req.iteration

                with open(meta_path, "w") as f:
                    json.dump(meta, f)

        return {"status": "success", "path": filename}
        
    raise HTTPException(status_code=500, detail=f"Fallo al generar el activo {req.asset_type}.")

@router.delete("/{project_id}")
async def delete_project(project_id: str):
    """
    Deletes a project's data and folder.
    """
    import shutil
    output_dir = os.path.join("temp", project_id)
    if os.path.exists(output_dir):
        shutil.rmtree(output_dir)
        return {"status": "success", "message": "Proyecto eliminado."}
    raise HTTPException(status_code=404, detail="Proyecto no encontrado.")

@router.get("/")
async def list_projects():
    """
    Lists all projects by reading meta.json from each subfolder in 'temp'.
    """
    projects = []
    temp_dir = "temp"
    if not os.path.exists(temp_dir):
        return []
    
    if not os.path.isdir(temp_dir):
        return []

    for project_id in os.listdir(temp_dir):
        p_path = os.path.join(temp_dir, project_id)
        if os.path.isdir(p_path):
            meta_path = os.path.join(p_path, "meta.json")
            if os.path.exists(meta_path):
                with open(meta_path, "r") as f:
                    projects.append(json.load(f))
    return projects

@router.post("/generate-video-preview")
async def generate_video_preview(req: VideoGenerateRequest):
    """
    Generates a 4-second video preview for a specific scene.
    """
    output_dir = os.path.join("temp", req.project_id)
    if not os.path.exists(output_dir):
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")

    meta_path = os.path.join(output_dir, "meta.json")
    if not os.path.exists(meta_path):
        raise HTTPException(status_code=404, detail="Metadata no encontrada.")

    with open(meta_path, "r") as f:
        meta = json.load(f)

    if req.scene_index >= len(meta.get('script', [])):
        raise HTTPException(status_code=400, detail="Escena no válida.")

    scene = meta['script'][req.scene_index]
    image_filename = scene.get('image_path')
    if not image_filename:
        raise HTTPException(status_code=400, detail="La escena no tiene una imagen base.")

    image_path = os.path.join(output_dir, image_filename)
    video_filename = f"scene_{req.scene_index}_v{scene.get('image_iteration', 0)}.mp4"
    video_path = os.path.join(output_dir, video_filename)

    # Use motion prompt if available, fallback to text or generic prompt
    motion_prompt = scene.get('motion_prompt', f"Cinematic movement, {scene.get('text', '')}")

    if animate_scene(image_path, motion_prompt, video_path):
        # Extract video duration using ffprobe
        from services.video_service import get_video_duration
        video_duration = get_video_duration(video_path)
        
        scene['video_path'] = video_filename
        if video_duration > 0:
            scene['video_duration'] = video_duration  # Save duration in seconds
            
        with open(meta_path, "w") as f:
            json.dump(meta, f)
        
        return {
            "status": "success", 
            "video_path": video_filename,
            "duration": video_duration  # Return duration to frontend
        }
    
    raise HTTPException(status_code=500, detail="Fallo en la generación de video.")

@router.post("/{project_id}/update-durations")
async def update_project_durations(project_id: str):
    """
    Migrates/updates duration metadata for existing projects.
    Scans all audio and video files in the project and extracts their durations.
    """
    output_dir = os.path.join("temp", project_id)
    meta_path = os.path.join(output_dir, "meta.json")
    
    if not os.path.exists(meta_path):
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")
    
    with open(meta_path, "r") as f:
        meta = json.load(f)
    
    from services.video_service import get_video_duration, get_audio_duration
    
    updated_count = 0
    for i, scene in enumerate(meta.get('script', [])):
        # Extract audio duration if audio exists but duration not saved
        if scene.get('audio_path') and 'audio_duration' not in scene:
            audio_path = os.path.join(output_dir, scene['audio_path'])
            if os.path.exists(audio_path):
                duration = get_audio_duration(audio_path)
                if duration > 0:
                    scene['audio_duration'] = duration
                    updated_count += 1
                    print(f"✅ Scene {i}: audio_duration = {duration}s")
        
        # Extract video duration if video exists but duration not saved
        if scene.get('video_path') and 'video_duration' not in scene:
            video_path = os.path.join(output_dir, scene['video_path'])
            if os.path.exists(video_path):
                duration = get_video_duration(video_path)
                if duration > 0:
                    scene['video_duration'] = duration
                    updated_count += 1
                    print(f"✅ Scene {i}: video_duration = {duration}s")
    
    # Save updated metadata
    with open(meta_path, "w") as f:
        json.dump(meta, f, indent=2)
    
    return {
        "status": "success",
        "updated_scenes": updated_count,
        "message": f"Actualizado {updated_count} escenas con información de duración."
    }

@router.get("/{project_id}")
async def get_project(project_id: str):
    """
    Retrieves a single project's data.
    """
    meta_path = os.path.join("temp", project_id, "meta.json")
    if os.path.exists(meta_path):
        with open(meta_path, "r") as f:
            return json.load(f)
    raise HTTPException(status_code=404, detail="Proyecto no encontrado.")
