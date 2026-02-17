import { useState, useEffect, useRef } from "react";
import "@/App.css";
import axios from "axios";
import { Play, Pause, SkipForward, SkipBack, ListMusic, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function App() {
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [playlist, setPlaylist] = useState(null);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  
  const playerRef = useRef(null);
  const intervalRef = useRef(null);

  // Load YouTube IFrame API
  useEffect(() => {
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    const firstScriptTag = document.getElementsByTagName('script')[0];
    firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

    window.onYouTubeIframeAPIReady = () => {
      console.log('YouTube IFrame API ready');
    };
  }, []);

  // Initialize player when video changes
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
    if (!playlistUrl || !apiKey) {
      toast.error("الرجاء إدخال رابط القائمة ومفتاح API");
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API}/playlist`, {
        playlist_url: playlistUrl,
        api_key: apiKey
      });
      
      setPlaylist(response.data);
      setCurrentVideoIndex(0);
      toast.success('تم تحميل ' + response.data.videos.length + ' أغنية');
    } catch (error) {
      console.error('Error loading playlist:', error);
      toast.error(error.response?.data?.detail || "فشل تحميل القائمة");
    }
    setLoading(false);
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
      
      {/* Background blur layer */}
      <div 
        className="fixed inset-0 w-full h-full object-cover blur-[120px] scale-110 opacity-40 z-0 transition-all duration-1000"
        style={{
          backgroundImage: 'url(' + currentThumbnail + ')',
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }}
      />
      
      {/* Overlay */}
      <div className="fixed inset-0 bg-black/50 z-10" />

      <div className="relative z-20 min-h-screen flex flex-col">
        {/* Setup section */}
        {!playlist && (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="w-full max-w-md space-y-6 backdrop-blur-2xl bg-white/5 p-8 rounded-3xl border border-white/10 shadow-2xl">
              <h1 className="text-4xl font-black text-center text-white mb-8">مشغل الأغاني</h1>
              
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-white/70 mb-2 block">رابط قائمة التشغيل</label>
                  <Input
                    data-testid="playlist-url-input"
                    placeholder="https://youtube.com/playlist?list=..."
                    value={playlistUrl}
                    onChange={(e) => setPlaylistUrl(e.target.value)}
                    className="bg-white/10 border-white/20 text-white placeholder:text-white/40 h-12"
                  />
                </div>
                
                <div>
                  <label className="text-sm text-white/70 mb-2 block">مفتاح YouTube API</label>
                  <Input
                    data-testid="api-key-input"
                    type="password"
                    placeholder="أدخل مفتاح API"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="bg-white/10 border-white/20 text-white placeholder:text-white/40 h-12"
                  />
                </div>
                
                <Button
                  data-testid="load-playlist-btn"
                  onClick={loadPlaylist}
                  disabled={loading}
                  className="w-full h-12 bg-white text-black hover:bg-white/90 font-bold text-lg rounded-full"
                >
                  {loading ? (
                    <>
                      <Loader2 className="ml-2 h-5 w-5 animate-spin" />
                      جاري التحميل...
                    </>
                  ) : (
                    'تحميل القائمة'
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Player section */}
        {playlist && (
          <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
            <div className="w-full max-w-6xl">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">
                
                {/* Controls section - Left side */}
                <div className="lg:col-span-7 space-y-8 order-2 lg:order-1">
                  {/* Song info */}
                  <div className="text-center lg:text-right space-y-3">
                    <h2 className="text-3xl md:text-4xl lg:text-5xl font-black text-white leading-tight" data-testid="song-title">
                      {currentVideo?.title || 'اسم الأغنية'}
                    </h2>
                    <p className="text-lg md:text-xl text-white/60 font-medium" data-testid="artist-name">
                      {currentVideo?.channel_title || 'اسم الفنان'}
                    </p>
                  </div>

                  {/* Controls */}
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
                      className="h-20 w-20 rounded-full bg-white text-black hover:bg-white/90 hover:scale-105 transition-transform shadow-lg shadow-white/20"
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

                  {/* Progress bar */}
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

                  {/* Playlist toggle */}
                  <div className="flex justify-center">
                    <Button
                      data-testid="playlist-toggle-btn"
                      onClick={() => setShowPlaylist(!showPlaylist)}
                      variant="ghost"
                      className="text-white/70 hover:text-white hover:bg-white/10 gap-2"
                    >
                      <ListMusic className="h-5 w-5" />
                      <span>قائمة التشغيل ({playlist.videos.length})</span>
                    </Button>
                  </div>
                </div>

                {/* Artwork - Right side */}
                <div className="lg:col-span-5 order-1 lg:order-2 flex justify-center">
                  <div className="relative aspect-square w-full max-w-[400px] lg:max-w-[500px]">
                    <img
                      data-testid="song-artwork"
                      src={currentThumbnail}
                      alt="Album Art"
                      className="w-full h-full object-cover rounded-[2.5rem] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.7)] border border-white/10 ring-1 ring-white/20"
                    />
                    {/* Hidden YouTube player */}
                    <div id="youtube-player" className="hidden" />
                  </div>
                </div>
              </div>

              {/* Playlist panel */}
              {showPlaylist && (
                <div className="mt-8 backdrop-blur-xl bg-black/40 border border-white/10 rounded-3xl p-6 max-h-[400px]" data-testid="playlist-panel">
                  <ScrollArea className="h-[350px]">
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
                          className={'flex items-center gap-4 p-3 rounded-xl cursor-pointer transition-all ' + (
                            index === currentVideoIndex
                              ? 'bg-white/20 border border-white/30'
                              : 'hover:bg-white/5 border border-transparent'
                          )}
                        >
                          <img
                            src={video.thumbnail}
                            alt={video.title}
                            className="w-16 h-16 object-cover rounded-lg"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-white font-medium truncate">{video.title}</p>
                            <p className="text-white/50 text-sm">{video.channel_title}</p>
                          </div>
                          <span className="text-white/50 text-sm">{video.duration}</span>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;