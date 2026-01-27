import os
import re
from googleapiclient.discovery import build
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("YOUTUBE_API_KEY")
youtube = build("youtube", "v3", developerKey=API_KEY)

def search_videos(query: str, max_results: int = 50, video_duration: str = 'any'):
    """
    Search for videos based on keywords (Costo: 100 unidades).
    video_duration: 'any', 'short' (<4m), 'medium' (4-20m), 'long' (>20m)
    """
    request = youtube.search().list(
        q=query,
        type="video",
        part="snippet",
        maxResults=max_results,
        videoDuration=video_duration,
        # order="viewCount" # Removing auto-sort to allow diverse results before frontend filtering
    )
    response = request.execute()
    
    videos = []
    for item in response.get("items", []):
        videos.append({
            "video_id": item["id"]["videoId"],
            "title": item["snippet"]["title"],
            "channel_id": item["snippet"]["channelId"],
            "channel_title": item["snippet"]["channelTitle"],
            "thumbnail": item["snippet"]["thumbnails"]["high"]["url"],
            "published_at": item["snippet"]["publishedAt"]
        })
    return videos

def get_video_and_channel_details(video_ids: list, channel_ids: list):
    """
    Batch request stats for videos and channels (Costo: ~2 unidades).
    """
    # 1. Video Stats
    v_request = youtube.videos().list(
        id=",".join(video_ids),
        part="statistics,contentDetails"
    )
    v_response = v_request.execute()
    
    video_map = {}
    for item in v_response.get("items", []):
        video_map[item["id"]] = {
            "views": int(item["statistics"].get("viewCount", 0)),
            "duration": item["contentDetails"]["duration"],
            "duration_sec": parse_duration_to_seconds(item["contentDetails"]["duration"])
        }
        
    # 2. Channel Stats
    c_request = youtube.channels().list(
        id=",".join(list(set(channel_ids))),
        part="statistics"
    )
    c_response = c_request.execute()
    
    channel_map = {}
    for item in c_response.get("items", []):
        channel_map[item["id"]] = {
            "subscribers": int(item["statistics"].get("subscriberCount", 0))
        }
        
    return video_map, channel_map

def parse_duration_to_seconds(duration: str):
    match = re.search(r'PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?', duration)
    if not match: return 0
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    return hours * 3600 + minutes * 60 + seconds

from datetime import datetime, timezone

def calculate_outlier_score(views: int, subscribers: int, published_at: str):
    """
    Viralit-style Outlier Score (0-100).
    Fórmula: (Vistas / Max(1, Subs)) * Factor Recencia.
    """
    if subscribers <= 0: subscribers = 1
    
    # 1. Base Ratio
    ratio = views / subscribers
    
    # 2. Recency Factor (Factor de Recencia)
    pub_date = datetime.fromisoformat(published_at.replace('Z', '+00:00'))
    now = datetime.now(timezone.utc)
    days_diff = (now - pub_date).days
    
    recency_factor = 1.0
    if days_diff <= 7: recency_factor = 2.0
    elif days_diff <= 30: recency_factor = 1.5
    elif days_diff <= 90: recency_factor = 1.2
    
    # 3. Normalize Score (Logarithmic scaling to keep it readable)
    # A ratio of 100 (100x more views than subs) is a pure 100 score.
    import math
    score = (math.log10(max(1, ratio * recency_factor)) / 2) * 100
    
    return min(100, round(score, 1))

def run_investigation(keywords: list, video_type: str = 'any'):
    """
    Main orchestration for Viralit-style discovery with Outlier Score.
    """
    query = " ".join(keywords)
    
    # 1. Search Videos (100 units)
    raw_videos = search_videos(query, max_results=50)
    if not raw_videos:
        return []
        
    video_ids = [v["video_id"] for v in raw_videos]
    channel_ids = [v["channel_id"] for v in raw_videos]
    
    # 2. Get Details (2 units)
    v_details, c_details = get_video_and_channel_details(video_ids, channel_ids)
    
    results = []
    for v in raw_videos:
        v_id = v["video_id"]
        c_id = v["channel_id"]
        
        v_data = v_details.get(v_id, {})
        c_data = c_details.get(c_id, {})
        
        views = v_data.get("views", 0)
        subs = c_data.get("subscribers", 1)
        pub_at = v["published_at"]
        
        outlier_score = calculate_outlier_score(views, subs, pub_at)
        
        results.append({
            "video_id": v_id,
            "title": v["title"],
            "thumbnail": v["thumbnail"],
            "published_at": pub_at,
            "duration": v_data.get("duration", ""),
            "duration_sec": v_data.get("duration_sec", 0),
            "views": views,
            "channel_title": v["channel_title"],
            "channel_id": c_id,
            "subscribers": subs,
            "outlier_score": outlier_score,
            "viral_ratio": round(views / max(1, subs), 2)
        })
        
    # Sort by Outlier Score
    results.sort(key=lambda x: x["outlier_score"], reverse=True)
    return results
