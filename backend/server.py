from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
import re


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# YouTube API setup
YOUTUBE_API_SERVICE_NAME = "youtube"
YOUTUBE_API_VERSION = "v3"

def get_youtube_service(api_key: str):
    return build(
        YOUTUBE_API_SERVICE_NAME,
        YOUTUBE_API_VERSION,
        developerKey=api_key,
        cache_discovery=False
    )

# Models
class VideoInfo(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    video_id: str
    title: str
    thumbnail: str
    duration: str
    channel_title: str

class PlaylistRequest(BaseModel):
    playlist_url: str
    api_key: Optional[str] = None

class SearchRequest(BaseModel):
    query: str
    max_results: Optional[int] = 20
    api_key: Optional[str] = None

class PlaylistResponse(BaseModel):
    playlist_id: str
    title: str
    videos: List[VideoInfo]

def extract_playlist_id(url: str) -> Optional[str]:
    """Extract playlist ID from YouTube URL"""
    patterns = [
        r'list=([a-zA-Z0-9_-]+)',
        r'playlist\?list=([a-zA-Z0-9_-]+)'
    ]
    
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    
    # If it's just the ID
    if len(url) > 10 and not '/' in url:
        return url
    
    return None

def parse_duration(duration: str) -> str:
    """Convert ISO 8601 duration to readable format"""
    import re
    
    match = re.match(r'PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?', duration)
    if not match:
        return "0:00"
    
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    
    if hours > 0:
        return f"{hours}:{minutes:02d}:{seconds:02d}"
    else:
        return f"{minutes}:{seconds:02d}"

@api_router.post("/playlist", response_model=PlaylistResponse)
async def get_playlist_info(request: PlaylistRequest):
    """Fetch playlist information and videos"""
    try:
        playlist_id = extract_playlist_id(request.playlist_url)
        if not playlist_id:
            raise HTTPException(status_code=400, detail="Invalid playlist URL")
        
        api_key = request.api_key or os.environ.get('YOUTUBE_API_KEY')
        if not api_key:
            raise HTTPException(status_code=400, detail="YouTube API key required")
        
        youtube = get_youtube_service(api_key)
        
        # Get playlist details
        playlist_request = youtube.playlists().list(
            part="snippet",
            id=playlist_id
        )
        playlist_response = playlist_request.execute()
        
        if not playlist_response.get('items'):
            raise HTTPException(status_code=404, detail="Playlist not found")
        
        playlist_title = playlist_response['items'][0]['snippet']['title']
        
        # Get playlist items
        videos = []
        next_page_token = None
        max_results = 50
        
        while True:
            playlist_items_request = youtube.playlistItems().list(
                part="snippet,contentDetails",
                playlistId=playlist_id,
                maxResults=max_results,
                pageToken=next_page_token
            )
            playlist_items_response = playlist_items_request.execute()
            
            # Get video IDs
            video_ids = [item['contentDetails']['videoId'] for item in playlist_items_response.get('items', [])]
            
            if video_ids:
                # Get video details including duration
                videos_request = youtube.videos().list(
                    part="contentDetails,snippet",
                    id=','.join(video_ids)
                )
                videos_response = videos_request.execute()
                
                for video in videos_response.get('items', []):
                    videos.append(VideoInfo(
                        video_id=video['id'],
                        title=video['snippet']['title'],
                        thumbnail=video['snippet']['thumbnails']['high']['url'],
                        duration=parse_duration(video['contentDetails']['duration']),
                        channel_title=video['snippet']['channelTitle']
                    ))
            
            next_page_token = playlist_items_response.get('nextPageToken')
            if not next_page_token:
                break
        
        return PlaylistResponse(
            playlist_id=playlist_id,
            title=playlist_title,
            videos=videos
        )
        
    except HttpError as e:
        error_content = str(e)
        if "quotaExceeded" in error_content:
            raise HTTPException(status_code=429, detail="YouTube API quota exceeded")
        elif "keyInvalid" in error_content:
            raise HTTPException(status_code=401, detail="Invalid YouTube API key")
        else:
            raise HTTPException(status_code=400, detail=f"YouTube API error: {str(e)}")
    except Exception as e:
        logging.error(f"Error fetching playlist: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.post("/search", response_model=List[VideoInfo])
async def search_videos(request: SearchRequest):
    """Search for videos on YouTube"""
    try:
        api_key = request.api_key or os.environ.get('YOUTUBE_API_KEY')
        if not api_key:
            raise HTTPException(status_code=400, detail="YouTube API key required")
        
        youtube = get_youtube_service(api_key)
        
        # Search for videos
        search_request = youtube.search().list(
            part="snippet",
            q=request.query,
            type="video",
            maxResults=request.max_results,
            videoCategoryId="10"
        )
        search_response = search_request.execute()
        
        # Get video IDs
        video_ids = [item['id']['videoId'] for item in search_response.get('items', [])]
        
        if not video_ids:
            return []
        
        # Get video details including duration
        videos_request = youtube.videos().list(
            part="contentDetails,snippet",
            id=','.join(video_ids)
        )
        videos_response = videos_request.execute()
        
        videos = []
        for video in videos_response.get('items', []):
            videos.append(VideoInfo(
                video_id=video['id'],
                title=video['snippet']['title'],
                thumbnail=video['snippet']['thumbnails']['high']['url'],
                duration=parse_duration(video['contentDetails']['duration']),
                channel_title=video['snippet']['channelTitle']
            ))
        
        return videos
        
    except HttpError as e:
        error_content = str(e)
        if "quotaExceeded" in error_content:
            raise HTTPException(status_code=429, detail="YouTube API quota exceeded")
        elif "keyInvalid" in error_content:
            raise HTTPException(status_code=401, detail="Invalid YouTube API key")
        else:
            raise HTTPException(status_code=400, detail=f"YouTube API error: {str(e)}")
    except Exception as e:
        logging.error(f"Error searching videos: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/")
async def root():
    return {"message": "Music Player API"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()