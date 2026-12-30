from utils.llm_service import ask_llm

def generate_keywords(user_prompt: str):
    """
    Uses AI to transform a theme/idea into a list of specific YouTube keywords.
    """
    system_prompt = """
    You are an expert YouTube SEO strategist. 
    The user will give you a niche or idea. 
    You must return a JSON object with a list of 8-12 specific, high-intent keywords in English.
    Focus on "faceless" or "cash cow" niche style if requested.
    
    Response format:
    {
      "keywords": ["keyword1", "keyword2", ...]
    }
    """
    
    result = ask_llm(system_prompt, user_prompt, use_json=True)
    if result:
        return result.get("keywords", [])
    
    # Fallback to simple split if both AI fail
    return [word.strip() for word in user_prompt.split() if len(word) > 3]

def generate_full_script(analysis_data: dict, topic: str):
    """
    Generates a high-retention script (<150 words) based on a structural breakdown.
    Includes visual prompts for DALL-E.
    """
    system_prompt = """
    You are a viral YouTube Shorts scriptwriter. 
    Using the structure below, write a script for a new video about: {topic}.
    
    Structure to follow (Structural Breakdown):
    - Hook: {hook}
    - Body Logic: {retention}
    - CTA Style: {cta}
    
    Requirements:
    - Language: Spanish (Neutral/Casual).
    - Length: Under 150 words.
    - Style: Fast-paced, high curiosity.
    - Format: JSON.
    
    Response format:
    {{
      "title": "...",
      "script": [
        { "text": "Sentence 1", "visual_prompt": "Description for DALL-E", "motion_prompt": "Description of movement for video generation (e.g. 'Cinematic shot, volcano erupting, lava flowing')" },
        ...
      ],
      "estimated_duration": "..."
    }}
    """
    formatted_system = system_prompt.format(
        topic=topic,
        hook=analysis_data.get('breakdown', {}).get('hook', 'Direct hook'),
        retention=analysis_data.get('breakdown', {}).get('retention', 'Fast facts'),
        cta=analysis_data.get('breakdown', {}).get('cta', 'Subscribe')
    )
    
    return ask_llm(formatted_system, "Genera el guion JSON completo ahora.", use_json=True)
