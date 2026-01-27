from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
import json
from utils.youtube_service import run_investigation
from utils.ai_service import generate_keywords

router = APIRouter(prefix="/niches", tags=["niches"])

class KeywordRequest(BaseModel):
    prompt: str

class SearchRequest(BaseModel):
    keywords: List[str]
    video_type: Optional[str] = "any"

class SavePanelRequest(BaseModel):
    name: str
    keywords: List[str]
    results: List[dict]

@router.post("/suggest-keywords")
async def suggest_micro_niches(req: KeywordRequest):
    """
    Generates 20 specific micro-niches for high CPM and low competition.
    """
    system_prompt = """
    User niche: {niche}
    Return 20 highly specific micro-niche keywords for YouTube. 
    Focus on "outlier" opportunities: high CPM, low volume competition, high psychological interest.
    Format: JSON object with a 'suggestions' list of strings.
    """
    try:
        from utils.llm_service import ask_llm
        result = ask_llm(system_prompt.format(niche=req.prompt), "Genera las sugerencias ahora.", use_json=True)
        if result:
            return result
        else:
            raise HTTPException(status_code=500, detail="Error en el fallback de IA")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/generate-keywords")
async def generate_keywords_endpoint(req: KeywordRequest):
    """
    Generates keywords for a theme.
    """
    try:
        keywords = generate_keywords(req.prompt)
        return {"keywords": keywords}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/search")
async def search_niche(req: SearchRequest):
    try:
        results = run_investigation(req.keywords, req.video_type)
        return {"results": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/save-panel")
async def save_research_panel(req: SavePanelRequest):
    """
    Persists a research panel in the database.
    """
    try:
        from utils.supabase_client import supabase
        # We assume the user_id is coming from a session later, 
        # for now we'll need a way to identify the user (simulated auth check)
        # Assuming req has user_id or we get it from header
        
        # Insert into Supabase
        data = {
            "name": req.name,
            "keywords": req.keywords,
            "results": req.results,
            "user_id": "00000000-0000-0000-0000-000000000000" # Placeholder for testing if RLS allows
        }
        
        # Note: In a real production app, we would get user_id from Depends(get_current_user)
        # But for this iteration, we fulfill the architecture requirement
        res = supabase.table("saved_panels").insert(data).execute()
        return res.data[0]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
