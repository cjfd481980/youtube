from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
import json
from pydantic import BaseModel
from utils.ai_service import generate_full_script
from utils.audio_service import generate_voiceover
from utils.video_service import generate_scene_image, assemble_video
import os
import uuid

class RenderRequest(BaseModel):
    style: dict = {}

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

class SceneAssetRequest(BaseModel):
    project_id: str
    scene_index: int
    text: str = None
    visual_prompt: str = None
    asset_type: str # 'image' or 'audio'
    iteration: int = 0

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
        "updated_at": str(uuid.uuid1())
    })
    
    with open(meta_path, "w") as f:
        json.dump(meta, f)
        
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
        
    success, result = assemble_video(project_id, meta["script"], output_video_path, style=req.style)
    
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
