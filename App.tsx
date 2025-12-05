
import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, SkipBack, SkipForward, Music, Upload, Volume2, Disc, Mic2, ListMusic, Infinity, Activity, Users, User, FileAudio, Download, History, RotateCcw, BarChart2, Zap, Layers, Disc3, Mic } from 'lucide-react';
import Visualizer from './components/Visualizer';
import AiMastering from './components/AiMastering';
import ThreeDCarousel from './components/ThreeDCarousel';
import { Track, AudioEngineState, PlaybackState, AiAnalysisData } from './types';
import { getTrackAnalysis, getSmartNextTrack, generateCoverImage } from './services/geminiService';
import { convertToWav, downloadBlob } from './services/audioConverter';

type SidebarTab = 'songs' | 'artists' | 'albums' | 'genres' | 'recent';

export default function App() {
  // State
  const [playlist, setPlaylist] = useState<Track[]>([]);
  const [recentTracks, setRecentTracks] = useState<Track[]>([]);
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(-1);
  const [playbackState, setPlaybackState] = useState<PlaybackState>(PlaybackState.STOPPED);
  const [volume, setVolume] = useState<number>(0.8);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<SidebarTab>('songs');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null); // Filter by artist/album/genre
  
  // AI & Mastering State
  const [aiData, setAiData] = useState<AiAnalysisData | null>(null);
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [isAiMasteringEnabled, setIsAiMasteringEnabled] = useState(true);
  const [isAiSessionActive, setIsAiSessionActive] = useState(false);

  // Audio Processing State
  const [isNormalizationEnabled, setIsNormalizationEnabled] = useState(false);

  // Conversion State
  const [convertingTrackId, setConvertingTrackId] = useState<string | null>(null);

  // Refs for Audio Engine
  const audioRef = useRef<HTMLAudioElement>(null);
  const engineRef = useRef<AudioEngineState>({
    audioContext: null,
    sourceNode: null,
    gainNode: null,
    analyserNode: null,
    splitterLow: null,
    splitterMidHigh: null,
    splitterMidLow: null,
    splitterHigh: null,
    compressorLow: null,
    compressorMid: null,
    compressorHigh: null,
    gainLow: null,
    gainMid: null,
    gainHigh: null,
    normalizerGain: null,
    normalizerLimiter: null
  });

  // Initialize Audio Context on user interaction
  const initAudioEngine = () => {
    if (engineRef.current.audioContext) return;

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioContextClass();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256; 
    
    // Final Master Volume
    const masterGain = ctx.createGain();

    // --- Normalization Chain ---
    // Pre-gain to boost signal before limiting
    const normGain = ctx.createGain(); 
    // Limiter (Compressor with high ratio)
    const normLimiter = ctx.createDynamicsCompressor();
    normLimiter.threshold.value = -3.0; // Ceiling
    normLimiter.knee.value = 0; // Hard knee
    normLimiter.ratio.value = 20; // Limiting ratio
    normLimiter.attack.value = 0.005; // Fast attack
    normLimiter.release.value = 0.1;

    // --- Multiband Splitter & Compressor Setup ---
    // Strategy: 3 Parallel paths (Low, Mid, High)
    
    // Low Band Path (< 200Hz)
    const lowFilter = ctx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 200;
    const lowComp = ctx.createDynamicsCompressor();
    const lowGain = ctx.createGain();

    // High Band Path (> 3000Hz)
    const highFilter = ctx.createBiquadFilter();
    highFilter.type = 'highpass';
    highFilter.frequency.value = 3000;
    const highComp = ctx.createDynamicsCompressor();
    const highGain = ctx.createGain();

    // Mid Band Path (200Hz - 3000Hz)
    // Series filters: HighPass 200 -> LowPass 3000
    const midFilterLow = ctx.createBiquadFilter();
    midFilterLow.type = 'highpass';
    midFilterLow.frequency.value = 200;
    const midFilterHigh = ctx.createBiquadFilter();
    midFilterHigh.type = 'lowpass';
    midFilterHigh.frequency.value = 3000;
    const midComp = ctx.createDynamicsCompressor();
    const midGain = ctx.createGain();

    // Default Compressor Settings (Neutral)
    [lowComp, midComp, highComp].forEach(comp => {
        comp.threshold.value = -24;
        comp.knee.value = 30;
        comp.ratio.value = 12;
        comp.attack.value = 0.003;
        comp.release.value = 0.25;
    });

    // --- Connect Graph ---
    const source = ctx.createMediaElementSource(audioRef.current!);
    
    // Split Source to 3 bands
    // Path 1: Low
    source.connect(lowFilter);
    lowFilter.connect(lowComp);
    lowComp.connect(lowGain);

    // Path 2: Mid
    source.connect(midFilterLow);
    midFilterLow.connect(midFilterHigh);
    midFilterHigh.connect(midComp);
    midComp.connect(midGain);

    // Path 3: High
    source.connect(highFilter);
    highFilter.connect(highComp);
    highComp.connect(highGain);

    // Merge Bands -> Analyser
    // We connect bands to the Analyser first to visualize the post-mix signal
    lowGain.connect(analyser);
    midGain.connect(analyser);
    highGain.connect(analyser);

    // Analyser -> Normalization Chain -> Master Gain -> Destination
    analyser.connect(normGain);
    normGain.connect(normLimiter);
    normLimiter.connect(masterGain);
    masterGain.connect(ctx.destination);

    engineRef.current = {
      audioContext: ctx,
      sourceNode: source,
      gainNode: masterGain,
      analyserNode: analyser,
      splitterLow: lowFilter,
      splitterMidLow: midFilterLow,
      splitterMidHigh: midFilterHigh,
      splitterHigh: highFilter,
      compressorLow: lowComp,
      compressorMid: midComp,
      compressorHigh: highComp,
      gainLow: lowGain,
      gainMid: midGain,
      gainHigh: highGain,
      normalizerGain: normGain,
      normalizerLimiter: normLimiter
    };
  };

  // Handle File Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newTracks: Track[] = Array.from(e.target.files).map((file: File) => {
        // Try to parse Artist - Title from filename
        const filename = file.name.replace(/\.[^/.]+$/, ""); // Remove extension
        let artist = "Ismeretlen Előadó";
        let name = filename;

        if (filename.includes(' - ')) {
          const parts = filename.split(' - ');
          artist = parts[0];
          name = parts.slice(1).join(' - ');
        }
        
        return {
          id: crypto.randomUUID(),
          file,
          name: name,
          artist: artist,
          album: "Ismeretlen Album", // Placeholder logic
          url: URL.createObjectURL(file)
        };
      });

      setPlaylist(prev => [...prev, ...newTracks]);
      
      if (currentTrackIndex === -1 && newTracks.length > 0) {
        setCurrentTrackIndex(0);
      }
    }
  };

  // WAV Conversion Handler
  const handleConvertToWav = async (e: React.MouseEvent, track: Track) => {
    e.stopPropagation(); // Prevent playing the song when clicking convert
    if (convertingTrackId) return; // Prevent multiple conversions at once

    setConvertingTrackId(track.id);

    try {
        // Use a temporary Offline Audio Context to decode
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        const tempCtx = new AudioContextClass();
        
        // Read file as ArrayBuffer
        const arrayBuffer = await track.file.arrayBuffer();
        
        // Decode
        const audioBuffer = await tempCtx.decodeAudioData(arrayBuffer);
        
        // Convert to WAV Blob
        const wavBlob = await convertToWav(audioBuffer);
        
        // Download
        downloadBlob(wavBlob, `${track.name}.wav`);
        
    } catch (error) {
        console.error("Conversion failed:", error);
        alert("Hiba történt a konvertálás során.");
    } finally {
        setConvertingTrackId(null);
    }
  };

  // Play Track & Fetch AI
  useEffect(() => {
    if (currentTrackIndex >= 0 && playlist[currentTrackIndex]) {
      const track = playlist[currentTrackIndex];
      
      // Update History (Recently Played)
      // Remove if exists to avoid duplicates, push to top
      setRecentTracks(prev => {
          const filtered = prev.filter(t => t.id !== track.id);
          return [track, ...filtered].slice(0, 50); // Keep last 50
      });

      if (audioRef.current) {
        if (!engineRef.current.audioContext) {
             initAudioEngine();
        } else if (engineRef.current.audioContext.state === 'suspended') {
             engineRef.current.audioContext.resume();
        }

        // Only update src if it changed to prevent reload
        const currentSrc = audioRef.current.getAttribute('src');
        if (currentSrc !== track.url) {
            audioRef.current.src = track.url;
            
            const playPromise = audioRef.current.play();
            if (playPromise !== undefined) {
                playPromise
                .then(() => setPlaybackState(PlaybackState.PLAYING))
                .catch(e => {
                    // AbortError is expected when skipping tracks rapidly
                    if (e.name !== 'AbortError') {
                        console.error("Playback failed", e);
                        setPlaybackState(PlaybackState.STOPPED);
                    }
                });
            }
        }
      }

      // Debounce AI fetch to prevent Quota Limits (429 Error)
      // Only fetch AI info if the user stays on the track for more than 2.5 seconds
      const aiTimeoutId = setTimeout(() => {
          fetchAiInfo(track);
      }, 2500);

      // Cleanup: clear timeout if track changes before 2.5s
      return () => clearTimeout(aiTimeoutId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrackIndex]);

  const fetchAiInfo = async (track: Track) => {
    // If we already have data for this track in a cache or store, we could skip.
    // For now, we fetch fresh.
    setIsLoadingAi(true);
    setAiData(null); // Reset
    
    try {
        // 1. Text Analysis
        const data = await getTrackAnalysis(track.name);
        if (data) {
            setAiData(data);
            
            // 2. Image Generation (only if track doesn't have one)
            // Nested check to ensure we only generate if analysis succeeded
            if (!track.coverImage) {
                const coverUrl = await generateCoverImage(data.genre, data.mood);
                if (coverUrl) {
                    setPlaylist(prev => prev.map(t => 
                        t.id === track.id ? { ...t, coverImage: coverUrl } : t
                    ));
                    // Also update recent tracks if the image changes
                    setRecentTracks(prev => prev.map(t => 
                        t.id === track.id ? { ...t, coverImage: coverUrl } : t
                    ));
                }
            }
        }
    } catch (error) {
        console.error("AI Fetch Error", error);
    } finally {
        setIsLoadingAi(false);
    }
  };

  // Apply AI Mastering Settings
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine.audioContext || !engine.compressorLow) return;

    if (isAiMasteringEnabled && aiData && aiData.mastering) {
        // Apply AI values with smooth transition
        const t = engine.audioContext.currentTime;
        const fadeTime = 1.5; // Smooth fade over 1.5s

        // Gains (Makeup Gain based on genre)
        engine.gainLow?.gain.setTargetAtTime(1 + (aiData.mastering.lowGain * 0.2), t, fadeTime);
        engine.gainMid?.gain.setTargetAtTime(1 + (aiData.mastering.midGain * 0.2), t, fadeTime);
        engine.gainHigh?.gain.setTargetAtTime(1 + (aiData.mastering.highGain * 0.2), t, fadeTime);

        // Compression Settings
        const ratio = Math.max(1, Math.min(20, aiData.mastering.compressionRatio / 2)); // Scale logic
        [engine.compressorLow, engine.compressorMid, engine.compressorHigh].forEach(comp => {
             if(comp) comp.ratio.setTargetAtTime(ratio, t, fadeTime);
        });

    } else {
        // Reset to Neutral (Flat response)
        const t = engine.audioContext.currentTime;
        engine.gainLow?.gain.setTargetAtTime(1, t, 0.5);
        engine.gainMid?.gain.setTargetAtTime(1, t, 0.5);
        engine.gainHigh?.gain.setTargetAtTime(1, t, 0.5);
        
        [engine.compressorLow, engine.compressorMid, engine.compressorHigh].forEach(comp => {
             if(comp) comp.ratio.setTargetAtTime(1, t, 0.5);
        });
    }
  }, [aiData, isAiMasteringEnabled]);

  // Apply Normalization Logic
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine.audioContext || !engine.normalizerGain) return;
    
    const t = engine.audioContext.currentTime;
    
    if (isNormalizationEnabled) {
        // Boost gain slightly to drive the limiter
        engine.normalizerGain.gain.setTargetAtTime(2.0, t, 0.2); // +6dB approx
    } else {
        // Unity gain (bypass effect)
        engine.normalizerGain.gain.setTargetAtTime(1.0, t, 0.2);
    }

  }, [isNormalizationEnabled]);

  const handleAiSessionNext = async () => {
    if (playlist.length < 2) return;
    setIsAiSessionActive(true);
    
    // Get list of song names, excluding current
    const currentName = playlist[currentTrackIndex]?.name || "";
    const otherTracks = playlist.filter(t => t.name !== currentName).map(t => t.name);
    
    // Get AI suggestion
    const suggestedTrackName = await getSmartNextTrack(currentName, otherTracks);
    
    if (suggestedTrackName) {
      const idx = playlist.findIndex(t => t.name === suggestedTrackName);
      if (idx !== -1) {
        setCurrentTrackIndex(idx);
      }
    }
    setIsAiSessionActive(false);
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (!engineRef.current.audioContext) initAudioEngine();
    if (engineRef.current.audioContext?.state === 'suspended') engineRef.current.audioContext.resume();

    if (playbackState === PlaybackState.PLAYING) {
      audioRef.current.pause();
      setPlaybackState(PlaybackState.PAUSED);
    } else {
      if (currentTrackIndex === -1 && playlist.length > 0) {
        setCurrentTrackIndex(0);
      } else {
        const playPromise = audioRef.current.play();
        if (playPromise !== undefined) {
            playPromise
            .then(() => setPlaybackState(PlaybackState.PLAYING))
            .catch(error => {
                if (error.name !== 'AbortError') {
                   console.error("Play failed:", error);
                   setPlaybackState(PlaybackState.PAUSED);
                }
            });
        }
      }
    }
  };

  // Handle Volume
  useEffect(() => {
    if (engineRef.current.gainNode) {
      engineRef.current.gainNode.gain.value = volume;
    }
  }, [volume]);

  const onTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      setDuration(audioRef.current.duration || 0);
    }
  };

  const onEnded = () => {
    // If AI Session is conceptually "active" (user clicked it recently), we could auto-trigger it here.
    // For now, standard next track logic:
    if (currentTrackIndex < playlist.length - 1) {
      setCurrentTrackIndex(prev => prev + 1);
    } else {
      setPlaybackState(PlaybackState.STOPPED);
    }
  };

  const formatTime = (time: number) => {
    if (!time) return "0:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  // --- Helpers for Filtering ---
  const getFilteredPlaylist = () => {
      // Base List
      let list = activeTab === 'recent' ? recentTracks : playlist;

      // Apply Category Filter
      if (selectedCategory) {
          if (activeTab === 'artists') {
              list = list.filter(t => t.artist === selectedCategory);
          } else if (activeTab === 'albums') {
              list = list.filter(t => t.album === selectedCategory);
          }
      }
      
      return list;
  };

  // Extract Unique Lists for Horizontal Menu
  const getUniqueArtists = () => Array.from(new Set(playlist.map(t => t.artist || "Unknown"))).sort();
  const getUniqueAlbums = () => Array.from(new Set(playlist.map(t => t.album || "Unknown"))).sort();
  const getUniqueGenres = () => {
      // Mock Genres since we don't store them persistently for all tracks yet
      return ["Deep House", "Techno", "Pop", "Rock", "Jazz", "Classical", "Ambient", "Hip Hop"];
  };

  // --- Render Functions ---

  const renderSidebarContent = () => {
    const displayList = getFilteredPlaylist();
    let emptyMessage = "Nincsenek zenék.";

    if (activeTab === 'recent') {
        emptyMessage = "Még nem hallgattál zenét.";
    }

    if (displayList.length === 0) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 text-center p-4">
              <Music size={48} className="mb-2 opacity-20" />
              <p>{emptyMessage}</p>
              {activeTab === 'songs' && <p className="text-sm">Tölts be fájlokat.</p>}
            </div>
        );
    }

    return (
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {displayList.map((track) => {
          // Find actual index in main playlist
          const mainIdx = playlist.findIndex(t => t.id === track.id);
          const isCurrent = playlist[currentTrackIndex]?.id === track.id;

          return (
          <div
            key={track.id}
            onClick={() => {
                if(mainIdx !== -1) setCurrentTrackIndex(mainIdx);
            }}
            className={`p-2.5 rounded-md cursor-pointer transition-all group flex items-center gap-3 relative ${
              isCurrent 
                ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400' 
                : 'hover:bg-zinc-800 text-zinc-400 hover:text-white border border-transparent'
            }`}
          >
             <div className="relative w-8 h-8 flex-shrink-0">
               {track.coverImage ? (
                  <img src={track.coverImage} alt="Cover" className="w-full h-full object-cover rounded" />
               ) : (
                  <div className={`w-full h-full flex items-center justify-center rounded bg-zinc-800 ${isCurrent ? 'text-emerald-500' : 'text-zinc-600'}`}>
                    <Music size={14} />
                  </div>
               )}
             </div>
             
             <div className="flex-1 min-w-0 pr-8">
                <p className="truncate text-sm font-medium">{track.name}</p>
                <p className="text-[10px] text-zinc-500 truncate">{track.artist}</p>
             </div>
             
             <button
                onClick={(e) => handleConvertToWav(e, track)}
                disabled={convertingTrackId !== null}
                className={`absolute right-2 p-1.5 rounded hover:bg-zinc-700 transition-opacity ${
                  convertingTrackId === track.id ? 'opacity-100 text-emerald-400' : 'opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-white'
                }`}
                title="Konvertálás WAV-ba"
             >
                {convertingTrackId === track.id ? (
                  <Activity size={14} className="animate-spin" />
                ) : (
                  <FileAudio size={14} />
                )}
             </button>

             {isCurrent && <div className="absolute right-2 top-2 w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse hidden group-hover:block" />}
          </div>
          );
        })}
      </div>
    );
  };

  const renderBottomHorizontalMenu = () => {
      // Only show for specific tabs
      if (!['artists', 'albums', 'genres'].includes(activeTab)) return null;
      
      let items: string[] = [];
      let icon = <Disc size={16} />;
      
      if (activeTab === 'artists') {
          items = getUniqueArtists();
          icon = <Mic size={16} />;
      } else if (activeTab === 'albums') {
          items = getUniqueAlbums();
          icon = <Disc3 size={16} />;
      } else if (activeTab === 'genres') {
          items = getUniqueGenres();
          icon = <Layers size={16} />;
      }

      if (items.length === 0) {
           return (
              <div className="w-full h-24 flex items-center justify-center text-zinc-600 text-sm">
                 Nincs adat.
              </div>
           );
      }

      return (
        <div className="w-full overflow-x-auto pb-2 scrollbar-hide z-20 mb-2">
            <div className="flex gap-4 px-4 min-w-max">
                {items.map((item, idx) => {
                    const isSelected = selectedCategory === item;
                    return (
                        <button
                            key={idx}
                            onClick={() => setSelectedCategory(isSelected ? null : item)}
                            className={`
                                flex flex-col items-center justify-center gap-2 
                                w-24 h-24 md:w-28 md:h-28 rounded-xl border transition-all duration-300
                                ${isSelected 
                                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 scale-105 shadow-lg shadow-emerald-900/50' 
                                    : 'bg-zinc-900/80 border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 hover:border-zinc-600'
                                }
                            `}
                        >
                            <div className={`p-3 rounded-full ${isSelected ? 'bg-emerald-500/20' : 'bg-zinc-800'}`}>
                                {icon}
                            </div>
                            <span className="text-xs font-medium text-center truncate w-full px-2">
                                {item}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
      );
  };

  // Tab switch handler
  const handleTabChange = (tab: SidebarTab) => {
      setActiveTab(tab);
      setSelectedCategory(null); // Reset filter when switching main tabs
  };

  return (
    <div className="flex h-screen w-full bg-zinc-950 text-white overflow-hidden selection:bg-emerald-500 selection:text-white font-sans">
      <audio
        ref={audioRef}
        onTimeUpdate={onTimeUpdate}
        onEnded={onEnded}
        crossOrigin="anonymous"
      />

      {/* Main Content (Left Side) */}
      <main className="flex-1 flex flex-col relative h-full min-w-0">
        {/* Mobile Header */}
        <div className="md:hidden p-4 flex justify-between items-center border-b border-zinc-800 bg-zinc-900">
            <span className="font-bold text-emerald-500 tracking-wider">EPILOGUE</span>
            <label className="text-zinc-400">
                <Upload size={20} />
                <input type="file" accept="audio/*" multiple onChange={handleFileUpload} className="hidden" />
            </label>
        </div>

        <div className="flex-1 flex flex-col p-6 md:p-10 overflow-hidden relative">
          
          {/* Header / Title Area */}
          <div className="flex flex-col items-center md:items-start mb-2 z-20">
             <h1 className="text-3xl md:text-5xl font-bold text-white tracking-tighter opacity-90 truncate">
                EPILOGUE
             </h1>
             <div className="flex items-center gap-3 mt-1">
               <h2 className="text-lg text-emerald-500 font-light truncate max-w-md">
                {currentTrackIndex >= 0 ? playlist[currentTrackIndex].name : "Válassz zenét"}
               </h2>
             </div>
          </div>

          {/* 3D Carousel in the Center */}
          <div className="flex-1 flex flex-col justify-center items-center perspective-1000 min-h-0 z-10">
             <ThreeDCarousel 
                tracks={getFilteredPlaylist()} 
                currentIndex={currentTrackIndex} 
                onSelect={(idx) => {
                     // Need to map back to original playlist index if filtered
                     const track = getFilteredPlaylist()[idx];
                     const originalIdx = playlist.findIndex(t => t.id === track.id);
                     if (originalIdx !== -1) setCurrentTrackIndex(originalIdx);
                }}
             />
          </div>

          {/* Bottom Horizontal Categories (Artists/Albums/Genres) */}
          <div className="w-full z-20 mt-auto">
              {renderBottomHorizontalMenu()}
          </div>

          {/* Very Thin Visualizer at Bottom of Main Area */}
          <div className="w-full mt-2 z-20">
              <Visualizer 
                analyser={engineRef.current.analyserNode} 
                isPlaying={playbackState === PlaybackState.PLAYING} 
              />
          </div>
        </div>

        {/* Playback Controls (Bottom Bar) */}
        <div className="h-24 bg-zinc-900 border-t border-zinc-800 px-6 flex items-center justify-between z-30 sticky bottom-0">
          
          <div className="hidden md:flex flex-col w-1/4">
             <span className="text-white font-medium truncate text-sm">{currentTrackIndex >= 0 ? playlist[currentTrackIndex].name : "-"}</span>
             <span className="text-xs text-zinc-500">{playbackState === PlaybackState.PLAYING ? 'Lejátszás...' : 'Megállítva'}</span>
          </div>

          <div className="flex flex-col items-center flex-1 max-w-xl">
             <div className="flex items-center gap-6 mb-2">
                <button 
                  onClick={() => setCurrentTrackIndex(prev => Math.max(0, prev - 1))}
                  className="text-zinc-400 hover:text-white transition-colors"
                >
                  <SkipBack size={24} />
                </button>
                
                <button 
                  onClick={togglePlay}
                  className="w-12 h-12 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center transition-all shadow-lg shadow-emerald-500/20 active:scale-95"
                >
                  {playbackState === PlaybackState.PLAYING ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" className="ml-1" />}
                </button>
                
                <button 
                  onClick={() => setCurrentTrackIndex(prev => Math.min(playlist.length - 1, prev + 1))}
                  className="text-zinc-400 hover:text-white transition-colors"
                >
                  <SkipForward size={24} />
                </button>
             </div>
             
             <div className="flex items-center gap-3 w-full text-xs font-mono text-zinc-500">
                <span>{formatTime(currentTime)}</span>
                <input 
                  type="range" 
                  min="0" 
                  max={duration || 100} 
                  value={currentTime} 
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (audioRef.current) audioRef.current.currentTime = val;
                    setCurrentTime(val);
                  }}
                  className="flex-1 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full"
                />
                <span>{formatTime(duration)}</span>
             </div>
          </div>

          <div className="flex items-center justify-end w-1/4 gap-3">
             {/* Normalizer Toggle */}
             <button
                onClick={() => setIsNormalizationEnabled(!isNormalizationEnabled)}
                className={`p-1.5 rounded transition-colors ${isNormalizationEnabled ? 'text-emerald-400 bg-emerald-500/10' : 'text-zinc-500 hover:text-zinc-300'}`}
                title="Hangerő Normalizálás (Limit)"
             >
                 <Zap size={18} fill={isNormalizationEnabled ? "currentColor" : "none"} />
             </button>

             <Volume2 size={20} className="text-zinc-400" />
             <input 
               type="range" 
               min="0" 
               max="1" 
               step="0.01" 
               value={volume} 
               onChange={(e) => setVolume(parseFloat(e.target.value))}
               className="w-24 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer"
             />
          </div>
        </div>
      </main>

      {/* Sidebar (Right Side) */}
      <aside className="w-96 bg-zinc-950 border-l border-zinc-800 flex flex-col hidden md:flex z-30 shadow-2xl">
        
        {/* Tab Navigation - Top of Sidebar */}
        <div className="px-2 pt-3 pb-1 border-b border-zinc-800 bg-zinc-900/50">
           <div className="flex items-center gap-1">
              <button 
                onClick={() => handleTabChange('songs')}
                className={`flex-1 py-2 rounded text-[10px] md:text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'songs' ? 'bg-zinc-800 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900'}`}
              >
                Dalok
              </button>
              <button 
                onClick={() => handleTabChange('artists')}
                className={`flex-1 py-2 rounded text-[10px] md:text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'artists' ? 'bg-zinc-800 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900'}`}
              >
                Előadók
              </button>
              <button 
                onClick={() => handleTabChange('albums')}
                className={`flex-1 py-2 rounded text-[10px] md:text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'albums' ? 'bg-zinc-800 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900'}`}
              >
                Albumok
              </button>
              <button 
                onClick={() => handleTabChange('genres')}
                className={`flex-1 py-2 rounded text-[10px] md:text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'genres' ? 'bg-zinc-800 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900'}`}
              >
                Műfajok
              </button>
              <button 
                onClick={() => handleTabChange('recent')}
                className={`flex-1 py-2 rounded text-[10px] md:text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'recent' ? 'bg-zinc-800 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900'}`}
              >
                Előzmények
              </button>
           </div>
        </div>

        {/* AI Mixer */}
        <div className="p-2 border-b border-zinc-800/50 bg-zinc-900/20">
           <AiMastering 
              data={aiData} 
              isLoading={isLoadingAi} 
              isEnabled={isAiMasteringEnabled}
              onToggle={() => setIsAiMasteringEnabled(!isAiMasteringEnabled)}
           />
           
           {/* AI Session Button */}
           <button
              onClick={handleAiSessionNext}
              disabled={isAiSessionActive || playlist.length < 2}
              className={`w-full mt-2 flex items-center justify-center gap-2 px-3 py-2 rounded text-xs font-semibold uppercase tracking-wider transition-all ${
                isAiSessionActive 
                  ? 'bg-zinc-800 text-zinc-400 cursor-wait'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white border border-zinc-700'
              }`}
            >
              {isAiSessionActive ? (
                <Activity size={14} className="animate-spin" />
              ) : (
                <Infinity size={14} />
              )}
              <span>{isAiSessionActive ? 'Keresés...' : 'AI Session Mix'}</span>
            </button>
        </div>
        
        {/* Sidebar Content (Song List) */}
        {renderSidebarContent()}

        <div className="p-4 border-t border-zinc-800 bg-zinc-900/50">
          <label className="flex items-center justify-center gap-2 w-full bg-zinc-800 hover:bg-zinc-700 text-white py-3 rounded-lg cursor-pointer transition-colors font-medium text-sm border border-zinc-700">
            <Upload size={18} />
            Zenék Hozzáadása
            <input 
              type="file" 
              accept="audio/*" 
              multiple 
              onChange={handleFileUpload} 
              className="hidden" 
            />
          </label>
        </div>
      </aside>

    </div>
  );
}
