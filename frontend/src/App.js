import { useState, useEffect, useRef } from "react";
import "@/App.css";
import axios from "axios";
import { Play, Pause, SkipForward, SkipBack, Search, X, ChevronRight, ChevronLeft, Trash2, Download, Bookmark, Link, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = BACKEND_URL + '/api';

function App() {
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [playlist, setPlaylist] = useState(null);
  const [savedPlaylists, setSavedPlaylists] = useState([]);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [showPlaylistBar, setShowPlaylistBar] = useState(false);
  const [viewMode, setViewMode] = useState('player');
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [currentTime24, setCurrentTime24] = useState(new Date());
  
  const playerRef = useRef(null);
  const intervalRef = useRef(null);
  const isInitializing = useRef(false);

  useEffect(() => {
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    const firstScriptTag = document.getElementsByTagName('script')[0];
    firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

    window.onYouTubeIframeAPIReady = () => {
      console.log('YouTube IFrame API ready');
    };
    
    loadSavedPlaylists();
    
    // Update clock every second
    const clockInterval = setInterval(() => {
      setCurrentTime24(new Date());
    }, 1000);
    
    return () => clearInterval(clockInterval);
  }, []);

  useEffect(() => {
    if (playlist && playlist.videos.length > 0 && window.YT && !isInitializing.current) {
      initializePlayer();
    }
  }, [currentVideoIndex, playlist]);

  const initializePlayer = () => {
    if (isInitializing.current) return;
    isInitializing.current = true;
    
    if (playerRef.current) {
      try {
        playerRef.current.destroy();
      } catch (e) {
        console.log('Error destroying player:', e);
      }
      playerRef.current = null;
    }

    const videoId = playlist.videos[currentVideoIndex].video_id;
    
    setTimeout(() => {
      playerRef.current = new window.YT.Player('youtube-player', {
        height: '360',
        width: '640',
        videoId: videoId,
        playerVars: {
          autoplay: 0,
          controls: 0,
          modestbranding: 1,
          rel: 0,
          enablejsapi: 1,
          playsinline: 1
        },
        events: {
          onReady: (event) => {
            console.log('Player ready');
            setDuration(event.target.getDuration());
            isInitializing.current = false;
            setIsPlaying(false);
          },
          onStateChange: (event) => {
            console.log('State changed:', event.data);
            if (event.data === 1) {
              setIsPlaying(true);
              startProgressTracking();
            } else if (event.data === 2) {
              setIsPlaying(false);
              stopProgressTracking();
            } else if (event.data === 0) {
              setIsPlaying(false);
              stopProgressTracking();
              handleNext();
            }
          },
          onError: (event) => {
            console.error('YouTube player error:', event.data);
            toast.error('خطأ في تشغيل الفيديو');
            isInitializing.current = false;
          }
        }
      });
    }, 100);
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

  const loadSavedPlaylists = async () => {
    try {
      const response = await axios.get(API + '/playlists/saved');
      setSavedPlaylists(response.data);
    } catch (error) {
      console.error('Error loading saved playlists:', error);
    }
  };

  const loadPlaylist = async (url) => {
    const urlToLoad = url || playlistUrl;
    if (!urlToLoad) {
      toast.error("الرجاء إدخال رابط القائمة");
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(API + '/playlist', {
        playlist_url: urlToLoad
      });
      
      setPlaylist(response.data);
      setCurrentVideoIndex(0);
      stopProgressTracking();
      toast.success('تم تحميل ' + response.data.videos.length + ' أغنية');
      setShowPlaylistBar(false);
      setPlaylistUrl("");
    } catch (error) {
      console.error('Error loading playlist:', error);
      toast.error(error.response?.data?.detail || "فشل تحميل القائمة");
    }
    setLoading(false);
  };

  const savePlaylist = async () => {
    if (!playlistUrl) {
      toast.error("الرجاء إدخال رابط القائمة");
      return;
    }

    setLoading(true);
    try {
      await axios.post(API + '/playlist/save', {
        playlist_url: playlistUrl
      });
      
      toast.success('تم حفظ القائمة');
      loadSavedPlaylists();
      setPlaylistUrl("");
      setShowPlaylistBar(false);
    } catch (error) {
      console.error('Error saving playlist:', error);
      toast.error(error.response?.data?.detail || "فشل حفظ القائمة");
    }
    setLoading(false);
  };

  const deleteSavedPlaylist = async (playlistId, e) => {
    e.stopPropagation();
    try {
      await axios.delete(API + '/playlist/saved/' + playlistId);
      toast.success('تم حذف القائمة');
      loadSavedPlaylists();
    } catch (error) {
      console.error('Error deleting playlist:', error);
      toast.error("فشل حذف القائمة");
    }
  };

  const loadSavedPlaylist = (playlistId) => {
    loadPlaylist('https://www.youtube.com/playlist?list=' + playlistId);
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
    setShowSearchBar(false);
    setSearchQuery("");
    stopProgressTracking();
    setProgress(0);
    setCurrentTime(0);
  };

  const togglePlay = () => {
    if (!playerRef.current || isInitializing.current) {
      console.log('Player not ready');
      toast.error('انتظر قليلاً حتى يتم تحميل الأغنية');
      return;
    }
    
    try {
      const playerState = playerRef.current.getPlayerState();
      console.log('Current player state:', playerState);
      
      if (playerState === 1 || isPlaying) {
        console.log('Pausing...');
        playerRef.current.pauseVideo();
        setIsPlaying(false);
      } else {
        console.log('Playing...');
        playerRef.current.playVideo().then(() => {
          console.log('Play started successfully');
          setIsPlaying(true);
        }).catch((err) => {
          console.error('Play error:', err);
          playerRef.current.playVideo();
          setTimeout(() => setIsPlaying(true), 500);
        });
      }
    } catch (e) {
      console.error('Error toggling play:', e);
      try {
        if (isPlaying) {
          playerRef.current.pauseVideo();
          setIsPlaying(false);
        } else {
          playerRef.current.playVideo();
          setTimeout(() => setIsPlaying(true), 500);
        }
      } catch (err) {
        toast.error('خطأ في التشغيل - جرب مرة أخرى');
      }
    }
  };

  const handleNext = () => {
    if (!playlist) return;
    const nextIndex = (currentVideoIndex + 1) % playlist.videos.length;
    setCurrentVideoIndex(nextIndex);
    setProgress(0);
    setCurrentTime(0);
    stopProgressTracking();
  };

  const handlePrevious = () => {
    if (!playlist) return;
    const prevIndex = currentVideoIndex === 0 ? playlist.videos.length - 1 : currentVideoIndex - 1;
    setCurrentVideoIndex(prevIndex);
    setProgress(0);
    setCurrentTime(0);
    stopProgressTracking();
  };

  const handleSeek = (value) => {
    if (!playerRef.current || isInitializing.current) return;
    try {
      const seekTime = (value[0] / 100) * duration;
      playerRef.current.seekTo(seekTime, true);
      setProgress(value[0]);
      setCurrentTime(seekTime);
    } catch (e) {
      console.error('Error seeking:', e);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  };

  const currentVideo = playlist?.videos[currentVideoIndex];
  const currentThumbnail = currentVideo?.thumbnail || 'https://images.unsplash.com/photo-1676068368612-1c8b3e2afed0?crop=entropy&cs=srgb&fm=jpg&q=85';
  
  // Clock formatting for Saudi Arabia
  const saudiTime = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Riyadh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(currentTime24);
  
  const saudiDate = new Intl.DateTimeFormat('ar-SA', {
    timeZone: 'Asia/Riyadh',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(currentTime24);
  
  const [dayName, ...dateParts] = saudiDate.split('، ');
  const dateStr = dateParts.join('، ');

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
        
        {/* Sidebar with slide animation */}
        <div className={'fixed top-0 right-0 h-full w-80 backdrop-blur-xl bg-black/30 border-l border-white/10 transition-transform duration-500 ease-in-out z-40 ' + (showSidebar ? 'translate-x-0' : 'translate-x-full')}>
          <div className="h-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-white">قوائم التشغيل</h3>
            </div>
            
            <ScrollArea className="h-[calc(100vh-80px)]">
              {savedPlaylists.length > 0 && (
                <div className="mb-6">
                  <h4 className="text-sm text-white/60 mb-3">القوائم المحفوظة</h4>
                  <div className="space-y-2">
                    {savedPlaylists.map((pl) => (
                      <div
                        key={pl.id}
                        onClick={() => loadSavedPlaylist(pl.playlist_id)}
                        className="flex items-center gap-3 p-3 rounded-lg cursor-pointer hover:bg-white/10 transition-all border border-white/10"
                      >
                        <img
                          src={pl.thumbnail}
                          alt={pl.title}
                          className="w-12 h-12 object-cover rounded"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-sm font-medium truncate">{pl.title}</p>
                          <p className="text-white/50 text-xs">{pl.video_count} فيديو</p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => deleteSavedPlaylist(pl.playlist_id, e)}
                          className="text-white/50 hover:text-red-400 p-1"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              {playlist && (
                <div>
                  <h4 className="text-sm text-white/60 mb-3">القائمة الحالية</h4>
                  <div className="space-y-2">
                    {playlist.videos.map((video, index) => (
                      <div
                        key={video.video_id}
                        data-testid={'playlist-item-' + index}
                        onClick={() => {
                          setCurrentVideoIndex(index);
                          setProgress(0);
                          setCurrentTime(0);
                          stopProgressTracking();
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
                </div>
              )}
            </ScrollArea>
          </div>
        </div>

        {/* Floating toggle button - moves with sidebar - TOP RIGHT */}
        <button
          data-testid={showSidebar ? "close-sidebar-btn" : "show-sidebar-btn"}
          onClick={() => setShowSidebar(!showSidebar)}
          className={'fixed top-4 h-12 w-12 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white flex items-center justify-center transition-all duration-500 ease-in-out z-50 ' + (showSidebar ? 'right-[21rem]' : 'right-4')}
        >
          {showSidebar ? (
            <ChevronRight className="h-6 w-6" />
          ) : (
            <ChevronLeft className="h-6 w-6" />
          )}
        </button>

        {/* Main Content */}
        <div className="flex-1 flex flex-col">
          
          {/* Menu button - between search and playlist */}
          <Button
            data-testid="menu-btn"
            onClick={() => setShowModeMenu(!showModeMenu)}
            className="fixed top-4 left-1/4 z-50 h-12 w-12 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white border-0 p-0 transition-all duration-300"
          >
            <Menu className="h-5 w-5" />
          </Button>
          
          {/* Mode menu dropdown */}
          {showModeMenu && (
            <div className="fixed top-20 left-1/4 -translate-x-1/2 z-50 backdrop-blur-xl bg-black/80 rounded-2xl p-2 border border-white/20 animate-in slide-in-from-top-2 duration-300">
              <button
                onClick={() => {
                  setViewMode('player');
                  setShowModeMenu(false);
                }}
                className={'w-full px-6 py-3 rounded-xl text-white font-medium transition-all ' + (viewMode === 'player' ? 'bg-white/20' : 'hover:bg-white/10')}
              >
                المشغل
              </button>
              <button
                onClick={() => {
                  setViewMode('clock');
                  setShowModeMenu(false);
                }}
                className={'w-full px-6 py-3 rounded-xl text-white font-medium transition-all ' + (viewMode === 'clock' ? 'bg-white/20' : 'hover:bg-white/10')}
              >
                الساعة
              </button>
            </div>
          )}
          
          {/* Search button - top left */}
          <Button
            data-testid="search-toggle-btn"
            onClick={() => {
              setShowSearchBar(!showSearchBar);
              if (showPlaylistBar) setShowPlaylistBar(false);
            }}
            className="fixed top-4 left-4 z-50 h-12 w-12 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white border-0 p-0 transition-all duration-300"
          >
            {showSearchBar ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </Button>
          
          {/* Search bar - beside search button */}
          {showSearchBar && (
            <div className="fixed top-4 left-20 z-50 flex items-center gap-2 animate-in slide-in-from-left-4 duration-300">
              <Input
                data-testid="search-input"
                placeholder="ابحث عن أغنية..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && searchVideos()}
                className="w-80 bg-white/20 backdrop-blur-md border-white/20 text-white placeholder:text-white/60 h-12 rounded-full"
              />
              <Button
                onClick={searchVideos}
                disabled={loading}
                className="h-12 w-12 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white border-0 p-0"
              >
                <Search className="h-5 w-5" />
              </Button>
            </div>
          )}
          
          {/* Playlist button - top center */}
          <Button
            data-testid="playlist-toggle-btn"
            onClick={() => {
              setShowPlaylistBar(!showPlaylistBar);
              if (showSearchBar) setShowSearchBar(false);
            }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 h-12 w-12 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white border-0 p-0 transition-all duration-300"
          >
            {showPlaylistBar ? <X className="h-5 w-5" /> : <Link className="h-5 w-5" />}
          </Button>
          
          {/* Playlist bar - beside playlist button */}
          {showPlaylistBar && (
            <div className="fixed top-4 left-1/2 translate-x-4 z-50 flex items-center gap-2 animate-in slide-in-from-left-4 duration-300">
              <Input
                data-testid="playlist-input"
                placeholder="رابط playlist من يوتيوب"
                value={playlistUrl}
                onChange={(e) => setPlaylistUrl(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && loadPlaylist()}
                className="w-80 bg-white/20 backdrop-blur-md border-white/20 text-white placeholder:text-white/60 h-12 rounded-full"
              />
              <Button
                onClick={() => loadPlaylist()}
                disabled={loading}
                className="h-12 w-12 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white border-0 p-0"
                title="تحميل"
              >
                <Download className="h-5 w-5" />
              </Button>
              <Button
                onClick={savePlaylist}
                disabled={loading}
                className="h-12 w-12 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white border-0 p-0"
                title="حفظ"
              >
                <Bookmark className="h-5 w-5" />
              </Button>
            </div>
          )}

          {/* Search Results */}
          {searchResults.length > 0 && (
            <div className="fixed top-36 left-4 w-96 max-h-[500px] backdrop-blur-xl bg-black/80 rounded-2xl p-4 z-50 border border-white/20 animate-in slide-in-from-top-4 duration-300">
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
              <ScrollArea className="h-[450px]">
                <div className="space-y-2">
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
              </ScrollArea>
            </div>
          )}

          {/* Playlist Dialog */}
          <Dialog open={false} onOpenChange={() => {}}>
            <DialogContent className="bg-black/90 backdrop-blur-xl border-white/20 text-white">
              <DialogHeader>
                <DialogTitle className="text-white text-xl">إضافة قائمة تشغيل</DialogTitle>
              </DialogHeader>
            </DialogContent>
          </Dialog>

          {/* Player or Clock section */}
          {playlist ? (
            viewMode === 'player' ? (
              <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
              <div className="w-full max-w-5xl">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">
                  
                  <div className="lg:col-span-5 order-1 lg:order-1 flex justify-center">
                    <div className="relative aspect-square w-full max-w-[400px] lg:max-w-[500px]">
                      <img
                        data-testid="song-artwork"
                        src={currentThumbnail}
                        alt="Album Art"
                        className="w-full h-full object-cover rounded-[2.5rem] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.7)]"
                      />
                      <div id="youtube-player" style={{ width: '100%', height: '100%', position: 'absolute', top: 0, left: 0, opacity: 0, pointerEvents: 'none' }} />
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-8 order-2 lg:order-2">
                    <div className="text-center lg:text-right space-y-3">
                      <h2 
                        className="text-2xl md:text-3xl lg:text-4xl font-bold text-white leading-tight"
                        style={{ textShadow: '0 2px 8px rgba(0,0,0,0.8)' }}
                        data-testid="song-title"
                      >
                        {currentVideo?.title || 'اسم الأغنية'}
                      </h2>
                      <p className="text-base md:text-lg text-white/60 font-medium" data-testid="artist-name" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.8)' }}>
                        {currentVideo?.channel_title || 'اسم الفنان'}
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-6">
                      <Button
                        data-testid="next-btn"
                        onClick={handleNext}
                        variant="ghost"
                        size="icon"
                        className="text-white/70 hover:text-white hover:bg-transparent transition-all h-12 w-12"
                      >
                        <SkipForward className="h-6 w-6" />
                      </Button>
                      
                      <Button
                        data-testid="play-pause-btn"
                        onClick={togglePlay}
                        variant="ghost"
                        className="text-white hover:text-white hover:bg-transparent hover:scale-110 transition-transform p-0 h-auto"
                      >
                        {isPlaying ? (
                          <Pause className="h-16 w-16" fill="white" />
                        ) : (
                          <Play className="h-16 w-16" fill="white" />
                        )}
                      </Button>
                      
                      <Button
                        data-testid="previous-btn"
                        onClick={handlePrevious}
                        variant="ghost"
                        size="icon"
                        className="text-white/70 hover:text-white hover:bg-transparent transition-all h-12 w-12"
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
              /* Clock View */
              <div className="flex-1 flex items-center justify-center p-6">
                <div className="flex items-center gap-16">
                  {/* Date - Left side */}
                  <div className="text-center text-white/80 space-y-2">
                    <p className="text-2xl font-medium">{dayName}</p>
                    <p className="text-xl">{dateStr.split(' ')[0]}</p>
                    <p className="text-xl">{dateStr.split(' ').slice(1).join(' ')}</p>
                  </div>
                  
                  {/* Divider */}
                  <div className="h-48 w-0.5 bg-white/20"></div>
                  
                  {/* Time - Center */}
                  <div className="text-center">
                    <h1 className="text-9xl font-bold text-white tracking-wider">
                      {saudiTime}
                    </h1>
                  </div>
                </div>
                
                {/* Hidden player - keeps music playing */}
                <div className="hidden">
                  <div id="youtube-player" style={{ width: '100%', height: '100%', position: 'absolute', opacity: 0, pointerEvents: 'none' }} />
                </div>
              </div>
            )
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
