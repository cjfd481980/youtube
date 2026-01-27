from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from youtube_transcript_api import YouTubeTranscriptApi
from utils.llm_service import ask_llm
import os

router = APIRouter(prefix="/analysis", tags=["analysis"])

class AnalysisRequest(BaseModel):
    video_id: str
    target_niche: str = ""

@router.get("/transcript/{video_id}")
async def get_transcript(video_id: str):
    try:
        transcript_data = YouTubeTranscriptApi().fetch(video_id, languages=['es', 'en'])
        text = " ".join([t.text for t in transcript_data])
        return {"transcript": text}
    except Exception as e:
        raise HTTPException(status_code=404, detail="Transcript not found for this video.")

@router.post("/reverse-engineer")
async def reverse_engineer(req: AnalysisRequest):
    # 1. Get Transcript
    transcript = ""
    try:
        api = YouTubeTranscriptApi()
        transcript_list = api.list(req.video_id)
        try:
            # Prefer Spanish or English
            transcript_obj = transcript_list.find_transcript(['es', 'en'])
        except:
            # Fallback to any available transcript (including auto-generated)
            transcript_obj = next(iter(transcript_list))
        
        transcript_data = transcript_obj.fetch()
        transcript = " ".join([t.text for t in transcript_data])
    except Exception as e:
        print(f"Transcript Error for {req.video_id}: {str(e)}")
        raise HTTPException(status_code=404, detail="No se pudo encontrar ninguna transcripción para este video.")

    if not transcript:
        raise HTTPException(status_code=404, detail="La transcripción de este video está vacía.")

    # 2. AI Analysis
    system_prompt = """
    You are a viral video architect. Analyze the provided transcript of a successful YouTube video.
    
    TASK:
    1. Identify the core topic and theme of the video.
    2. Deconstruct the structure into:
       - Hook (0-3s): Why did people stay?
       - Retention points: What kept them watching? (Specific techniques/stories used).
       - CTA: What was the call to action?
    3. Suggest 3 NEW script ideas that follow THIS EXACT psychological structure.
    
    IMPORTANT: The new ideas MUST be relevant to the theme of the analyzed video (or a very close sub-niche) 
    even while adapting to the target niche: {niche}. If the target niche is "general", 
    stick strictly to the original video's topic but find a fresh angle.
    
    Response format: JSON object.
    {{
      "breakdown": {{ "hook": "...", "retention": "...", "cta": "..." }},
      "variations": [
        {{ "title": "...", "hook": "...", "body": "...", "cta": "..." }},
        ...
      ]
    }}
    """
    
    formatted_prompt = system_prompt.format(niche=req.target_niche)
    user_message = f"Transcript: {transcript}"
    
    result = ask_llm(formatted_prompt, user_message, use_json=True)
    if result:
        return result
    else:
        raise HTTPException(status_code=500, detail="Fallo en el análisis de IA tras intentar fallback.")
