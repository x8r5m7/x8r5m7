import { useState, useEffect, useRef } from "react";
import "@/App.css";
import axios from "axios";
import { Play, Pause, SkipForward, SkipBack, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = BACKEND_URL + '/api';

function App() {
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [playlist, setPlaylist] = useState(null);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [showSearch, setShowSearch] = useState(false);
  
  const playerRef = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    const firstScriptTag = document.getElementsByTagName('script')[0];
    firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

    window.onYouTubeIframeAPIReady = () => {
      console.log('YouTube IFrame API ready');
    };
  }, []);

  useEffect(() => {
    if (playlist && playlist.videos.length > 0 && window.YT) {
      initializePlayer();
    }
  }, [currentVideoIndex, playlist]);

  const initializePlayer = () => {
    if (playerRef.current) {
      playerRef.current.destroy();
    }

    const videoId = playlist.videos[currentVideoIndex].video_id;
    
    playerRef.current = new window.YT.Player('youtube-player', {
      videoId: videoId,
      playerVars: {
        autoplay: 0,
        controls: 0,
        modestbranding: 1,
        rel: 0
      },
      events: {
        onReady: (event) => {
          setDuration(event.target.getDuration());
          if (isPlaying) {
            event.target.playVideo();
          }
        },
        onStateChange: (event) => {
          if (event.data === window.YT.PlayerState.PLAYING) {
            setIsPlaying(true);
            startProgressTracking();
          } else if (event.data === window.YT.PlayerState.PAUSED) {
            setIsPlaying(false);
            stopProgressTracking();
          } else if (event.data === window.YT.PlayerState.ENDED) {
            handleNext();
          }
        }
      }
    });
  };

  const startProgressTracking = () => {
    stopProgressTracking();
    intervalRef.current = setInterval(() => {
      if (playerRef.current && playerRef.current.getCurrentTime) {
        const current = playerRef.current.getCurrentTime();
        const total = playerRef.current.getDuration();
        setCurrentTime(current);
        setProgress((current / total) * 100);
      }
    }, 1000);
  };

  const stopProgressTracking = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const loadPlaylist = async () => {
    if (!playlistUrl) {
      toast.error("الرجاء إدخال رابط القائمة");
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(API + '/playlist', {
        playlist_url: playlistUrl
      });
      
      setPlaylist(response.data);
      setCurrentVideoIndex(0);
      toast.success('تم تحميل ' + response.data.videos.length + ' أغنية');
      setShowSearch(false);
    } catch (error) {
      console.error('Error loading playlist:', error);
      toast.error(error.response?.data?.detail || "فشل تحميل القائمة");
    }
    setLoading(false);
  };

  const searchVideos = async () => {
    if (!searchQuery) {
      toast.error("الرجاء إدخال كلمة البحث");
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(API + '/search', {
        query: searchQuery,
        max_results: 20
      });
      
      setSearchResults(response.data);
      if (response.data.length === 0) {
        toast.error("لم يتم العثور على نتائج");
      } else {
        toast.success('تم العثور على ' + response.data.length + ' نتيجة');
      }
    } catch (error) {
      console.error('Error searching:', error);
      toast.error(error.response?.data?.detail || "فشل البحث");
    }
    setLoading(false);
  };

  const playFromSearch = (video) => {
    setPlaylist({
      playlist_id: 'search',
      title: 'نتائج البحث',
      videos: [video]
    });
    setCurrentVideoIndex(0);
    setSearchResults([]);
    setShowSearch(false);
    setProgress(0);
    setCurrentTime(0);
  };

  const togglePlay = () => {
    if (!playerRef.current) return;
    
    if (isPlaying) {
      playerRef.current.pauseVideo();
    } else {
      playerRef.current.playVideo();
    }
  };

  const handleNext = () => {
    if (!playlist) return;
    const nextIndex = (currentVideoIndex + 1) % playlist.videos.length;
    setCurrentVideoIndex(nextIndex);
    setProgress(0);
    setCurrentTime(0);
  };

  const handlePrevious = () => {
    if (!playlist) return;
    const prevIndex = currentVideoIndex === 0 ? playlist.videos.length - 1 : currentVideoIndex - 1;
    setCurrentVideoIndex(prevIndex);
    setProgress(0);
    setCurrentTime(0);
  };

  const handleSeek = (value) => {
    if (!playerRef.current) return;
    const seekTime = (value[0] / 100) * duration;
    playerRef.current.seekTo(seekTime, true);
    setProgress(value[0]);
    setCurrentTime(seekTime);
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  };

  const currentVideo = playlist?.videos[currentVideoIndex];
  const currentThumbnail = currentVideo?.thumbnail || 'https://images.unsplash.com/photo-1676068368612-1c8b3e2afed0?crop=entropy&cs=srgb&fm=jpg&q=85';

  return (
    <div className="App" dir="rtl">
      <Toaster position="top-center" richColors />
      
      <div 
        className="fixed inset-0 w-full h-full object-cover blur-sm scale-105 opacity-70 z-0 transition-all duration-1000"
        style={{
          backgroundImage: 'url(' + currentThumbnail + ')',
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }}
      />
      
      <div className="fixed inset-0 bg-black/50 z-10" />

      <div className="relative z-20 min-h-screen flex">
        
        {/* Compact Playlist Sidebar */}
        {playlist && (
          <div className="hidden lg:block w-80 backdrop-blur-xl bg-black/30 border-l border-white/10 p-6">
            <h3 className="text-xl font-bold text-white mb-4">{playlist.title}</h3>
            <ScrollArea className="h-[calc(100vh-120px)]">
              <div className="space-y-2">
                {playlist.videos.map((video, index) => (
                  <div
                    key={video.video_id}
                    data-testid={'playlist-item-' + index}
                    onClick={() => {
                      setCurrentVideoIndex(index);
                      setProgress(0);
                      setCurrentTime(0);
                    }}
                    className={'flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-all ' + (
                      index === currentVideoIndex
                        ? 'bg-white/20 border border-white/30'
                        : 'hover:bg-white/10 border border-transparent'
                    )}
                  >
                    <img
                      src={video.thumbnail}
                      alt={video.title}
                      className="w-12 h-12 object-cover rounded"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm font-medium truncate">{video.title}</p>
                      <p className="text-white/50 text-xs">{video.duration}</p>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 flex flex-col">
          
          {/* Search Bar */}
          <div className="p-6 backdrop-blur-xl bg-black/20 border-b border-white/10">
            <div className="max-w-4xl mx-auto flex gap-3">
              <div className="flex-1 flex gap-2">
                <Input
                  data-testid="search-input"
                  placeholder="ابحث عن أغنية..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && searchVideos()}
                  className="bg-white/10 border-white/20 text-white placeholder:text-white/40 h-12"
                />
                <Button
                  data-testid="search-btn"
                  onClick={searchVideos}
                  disabled={loading}
                  className="h-12 w-12 bg-white/20 hover:bg-white/30 text-white border-0"
                >
                  <Search className="h-5 w-5" />
                </Button>
              </div>
              
              <div className="flex gap-2">
                <Input
                  data-testid="playlist-url-input"
                  placeholder="أو رابط playlist"
                  value={playlistUrl}
                  onChange={(e) => setPlaylistUrl(e.target.value)}
                  className="bg-white/10 border-white/20 text-white placeholder:text-white/40 h-12 w-64"
                />
                <Button
                  data-testid="load-playlist-btn"
                  onClick={loadPlaylist}
                  disabled={loading}
                  className="h-12 bg-white/20 hover:bg-white/30 text-white border-0"
                >
                  تحميل
                </Button>
              </div>
            </div>

            {/* Search Results */}
            {searchResults.length > 0 && (
              <div className="mt-4 max-w-4xl mx-auto backdrop-blur-xl bg-black/40 rounded-2xl p-4 max-h-[300px] overflow-y-auto">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-white font-bold">نتائج البحث</h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSearchResults([])}
                    className="text-white/70 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {searchResults.map((video) => (
                    <div
                      key={video.video_id}
                      onClick={() => playFromSearch(video)}
                      className="flex items-center gap-3 p-2 rounded-lg cursor-pointer hover:bg-white/10 transition-all"
                    >
                      <img
                        src={video.thumbnail}
                        alt={video.title}
                        className="w-16 h-16 object-cover rounded"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm font-medium truncate">{video.title}</p>
                        <p className="text-white/50 text-xs">{video.channel_title}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Player section */}
          {playlist ? (
            <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
              <div className="w-full max-w-5xl">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">
                  
                  {/* Artwork - Left side */}
                  <div className="lg:col-span-5 order-1 lg:order-1 flex justify-center">
                    <div className="relative aspect-square w-full max-w-[400px] lg:max-w-[500px]">
                      <img
                        data-testid="song-artwork"
                        src={currentThumbnail}
                        alt="Album Art"
                        className="w-full h-full object-cover rounded-[2.5rem] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.7)]"
                      />
                      <div id="youtube-player" className="hidden" />
                    </div>
                  </div>

                  {/* Controls section - Right side */}
                  <div className="lg:col-span-7 space-y-8 order-2 lg:order-2">
                    <div className="text-center lg:text-right space-y-3">
                      <h2 className="text-3xl md:text-4xl lg:text-5xl font-black text-white leading-tight" data-testid="song-title">
                        {currentVideo?.title || 'اسم الأغنية'}
                      </h2>
                      <p className="text-lg md:text-xl text-white/60 font-medium" data-testid="artist-name">
                        {currentVideo?.channel_title || 'اسم الفنان'}
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-6">
                      <Button
                        data-testid="previous-btn"
                        onClick={handlePrevious}
                        variant="ghost"
                        size="icon"
                        className="text-white/70 hover:text-white hover:bg-white/10 transition-all h-12 w-12 rounded-full"
                      >
                        <SkipForward className="h-6 w-6" />
                      </Button>
                      
                      <Button
                        data-testid="play-pause-btn"
                        onClick={togglePlay}
                        className="h-20 w-20 bg-white text-black hover:bg-white/90 hover:scale-105 transition-transform"
                        style={{ borderRadius: 0 }}
                      >
                        {isPlaying ? (
                          <Pause className="h-8 w-8" fill="currentColor" />
                        ) : (
                          <Play className="h-8 w-8 mr-1" fill="currentColor" />
                        )}
                      </Button>
                      
                      <Button
                        data-testid="next-btn"
                        onClick={handleNext}
                        variant="ghost"
                        size="icon"
                        className="text-white/70 hover:text-white hover:bg-white/10 transition-all h-12 w-12 rounded-full"
                      >
                        <SkipBack className="h-6 w-6" />
                      </Button>
                    </div>

                    <div className="space-y-2" dir="ltr">
                      <Slider
                        data-testid="progress-slider"
                        value={[progress]}
                        max={100}
                        step={0.1}
                        onValueChange={handleSeek}
                        className="cursor-pointer"
                      />
                      <div className="flex justify-between text-sm text-white/50">
                        <span>{formatTime(currentTime)}</span>
                        <span>{formatTime(duration)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6">
              <div className="text-center text-white/60">
                <Search className="h-16 w-16 mx-auto mb-4 opacity-50" />
                <p className="text-xl">ابحث عن أغنية أو حمّل playlist للبدء</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
